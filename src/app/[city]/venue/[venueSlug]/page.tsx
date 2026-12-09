// Venue page: "The Stables, Trade Centre". What is on at one venue, the offers
// it posted for this week, and where it is. People search venues by name more
// than anything else, and until this page existed there was nothing to land on.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import MarketingShell from '@/components/marketing/MarketingShell';
import JsonLd from '@/components/seo/JsonLd';
import { SeoIntro } from '@/components/seo/ServerEventList';
import { VenueEventCards, VenueOfferCard, type VenueCardEvent } from '@/components/seo/VenueEventCards';
import { eventPath } from '@/lib/event-link';
import { slugifyArea } from '@/lib/areas';
import { getCityEvents, getCityServerConfig, isKnownCity, type CityServerConfig } from '@/lib/server-data';
import { buildItemListSchema } from '@/lib/seo-schema';
import {
  cityToday, describeSources, formatLongDate, onDates, toSeoEvents, upcoming, weekDates, type SeoEvent,
} from '@/lib/seo-events';
import {
  findVenue, isVenueSlug, VENUE_INDEX_MIN_EVENTS, venueOffers, venuePath, type OfferGroup, type SeoVenue,
} from '@/lib/seo-venues';
import { T } from '@/lib/theme/tokens';

const BASE = 'https://wheresmyvibe.com';

interface Props {
  params: Promise<{ city: string; venueSlug: string }>;
}

interface VenueData {
  cfg: CityServerConfig;
  today: string;
  venue: SeoVenue;
  events: SeoEvent[];
  /** Offers posted with events in the next seven days. */
  offers: OfferGroup[];
  sources: string;
}

async function loadVenue(city: string, venueSlug: string): Promise<VenueData | null> {
  if (!isVenueSlug(venueSlug) || !(await isKnownCity(city))) return null;
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const venue = findVenue(toSeoEvents(raw, cfg), venueSlug);
  if (!venue) return null;
  const today = cityToday(cfg);
  const events = upcoming(venue.events, today);
  return {
    cfg,
    today,
    venue,
    events,
    offers: venueOffers(onDates(events, weekDates(today))),
    sources: describeSources(venue.events.map((e) => e.raw)),
  };
}

/** What a card needs from each event, so the page does not ship whole records to the browser. */
function toCards(events: readonly SeoEvent[], city: string): VenueCardEvent[] {
  return events.map((event) => ({
    id: event.id,
    href: eventPath(city, event.raw) ?? `/${city}/event/${event.id}`,
    name: event.name,
    date: event.date,
    time: event.time,
    price: event.price,
    free: event.free,
    eventCategories: event.raw?.event_categories ?? null,
    media1: event.raw?.media_url_1 ?? null,
    mediaType1: event.raw?.media_type_1 ?? null,
    media2: event.raw?.media_url_2 ?? null,
    mediaType2: event.raw?.media_type_2 ?? null,
  }));
}

function placeLine(venue: SeoVenue, cityName: string): string {
  return venue.area ? `${venue.area}, ${cityName}` : cityName;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, venueSlug } = await params;
  const data = await loadVenue(city, venueSlug);
  if (!data) return { title: "Venue not found | Where's My Vibe", robots: { index: false, follow: true } };
  const { cfg, venue, events, offers } = data;
  const where = venue.area ?? cfg.displayName;
  // "offers" is in the title only when the page shows one.
  const title = offers.length > 0
    ? `${venue.name}, ${where}: offers, events and what's on this week | Where's My Vibe`
    : `${venue.name}, ${where}: events and what's on this week | Where's My Vibe`;
  const description = offers.length > 0
    ? `Upcoming nights at ${venue.name} in ${placeLine(venue, cfg.displayName)}: this week's offers, events and entry details as the venue posted them.`
    : `Upcoming nights at ${venue.name} in ${placeLine(venue, cfg.displayName)}: events, times and entry details.`;
  const path = venuePath(city, venue.slug);
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(events.length < VENUE_INDEX_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: path, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-image-v2.png'] },
  };
}

const linkStyle = { color: T.ink, fontSize: 13, textDecoration: 'underline' } as const;
const subheadStyle = { fontSize: 14, fontWeight: 600, color: T.ink, margin: '0 0 6px' } as const;
const lineStyle = { fontSize: 13, lineHeight: 1.55, color: T.inkMuted, margin: 0 } as const;

function placeSchema(venue: SeoVenue, city: string, cityName: string): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@type': 'Place',
    name: venue.name,
    url: `${BASE}${venuePath(city, venue.slug)}`,
    ...(venue.address
      ? { address: { '@type': 'PostalAddress', streetAddress: venue.address, addressLocality: cityName } }
      : {}),
    ...(venue.lat != null && venue.lng != null
      ? { geo: { '@type': 'GeoCoordinates', latitude: venue.lat, longitude: venue.lng } }
      : {}),
    ...(venue.instagram ? { sameAs: [`https://www.instagram.com/${venue.instagram}/`] } : {}),
  };
}

export default async function VenuePage({ params }: Props) {
  const { city, venueSlug } = await params;
  const data = await loadVenue(city, venueSlug);
  if (!data) notFound();
  const { cfg, today, venue, events, offers, sources } = data;
  const cityName = cfg.displayName;
  const heading = venue.area ? `${venue.name}, ${venue.area}` : `${venue.name}, ${cityName}`;
  const nights = events.length === 1 ? 'upcoming night' : 'upcoming nights';
  const answer = events.length > 0
    ? `Where's My Vibe lists ${events.length} ${nights} at ${venue.name} in ${placeLine(venue, cityName)}, read from ${sources} and updated on ${formatLongDate(today)}.`
    : `${venue.name} has not posted any upcoming nights this week. Last checked ${formatLongDate(today)}.`;
  const itemList = buildItemListSchema(events.map((e) => e.raw), city, `What's on at ${venue.name}`);
  const mapUrl = venue.lat != null && venue.lng != null
    ? `https://www.google.com/maps/search/?api=1&query=${venue.lat},${venue.lng}`
    : null;

  return (
    <MarketingShell>
      <JsonLd data={placeSchema(venue, city, cityName)} />
      {itemList && <JsonLd data={itemList} />}
      <SeoIntro heading={heading} answer={answer} />

      {offers.length > 0 && (
        <section style={{ paddingTop: 8 }}>
          <h2 style={{ ...subheadStyle, margin: 0, padding: '4px 16px 0' }}>This week at {venue.name}</h2>
          <VenueOfferCard groups={offers} />
        </section>
      )}

      {events.length > 0 && (
        <section>
          <h2 style={{ ...subheadStyle, margin: 0, padding: '8px 16px 0' }}>What&rsquo;s on at {venue.name}</h2>
          <VenueEventCards events={toCards(events, city)} city={city} />
        </section>
      )}

      <section style={{ padding: '4px 16px 16px' }}>
        <h2 style={subheadStyle}>Where it is</h2>
        {venue.address && <p style={lineStyle}>{venue.address}</p>}
        <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
          {mapUrl && (
            <li><a href={mapUrl} rel="noopener noreferrer" target="_blank" style={linkStyle}>Open in Google Maps</a></li>
          )}
          {venue.instagram && (
            <li>
              <a href={`https://www.instagram.com/${venue.instagram}/`} rel="noopener noreferrer" target="_blank" style={linkStyle}>
                @{venue.instagram} on Instagram
              </a>
            </li>
          )}
          {venue.area && (
            <li><Link href={`/${city}/area/${slugifyArea(venue.area)}`} style={linkStyle}>More in {venue.area}</Link></li>
          )}
          <li><Link href={`/${city}/venues`} style={linkStyle}>Every venue in {cityName}</Link></li>
          <li><Link href={`/${city}/map`} style={linkStyle}>Open the {cityName} map</Link></li>
        </ul>
      </section>
    </MarketingShell>
  );
}
