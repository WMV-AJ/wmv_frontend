// Every venue with something on, A to Z inside each area. With /events it
// puts every venue and event page within two clicks of the city page.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import MarketingShell from '@/components/marketing/MarketingShell';
import { SeoIntro } from '@/components/seo/ServerEventList';
import { getCityEvents, getCityServerConfig, isKnownCity, type CityServerConfig } from '@/lib/server-data';
import { cityToday, formatLongDate, THIN_PAGE_MIN_EVENTS, toSeoEvents, upcoming } from '@/lib/seo-events';
import { groupVenues, venuePath, type SeoVenue } from '@/lib/seo-venues';
import JsonLd from '@/components/seo/JsonLd';
import { MORE_LISTS_LIVE } from '@/lib/live-pages/more-lists';
import { T } from '@/lib/theme/tokens';

interface Props {
  params: Promise<{ city: string }>;
}

const OTHER_AREAS = 'Other areas';

interface VenuesData {
  cfg: CityServerConfig;
  today: string;
  venues: SeoVenue[];
  eventCount: number;
}

async function loadVenues(city: string): Promise<VenuesData | null> {
  if (!(await isKnownCity(city))) return null;
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const events = upcoming(toSeoEvents(raw, cfg), today);
  return { cfg, today, venues: groupVenues(events), eventCount: events.length };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city } = await params;
  const data = await loadVenues(city);
  if (!data) return { title: "Where's My Vibe", robots: { index: false, follow: true } };
  const cityName = data.cfg.displayName;
  const title = `Bars, clubs and venues in ${cityName}: full A to Z list | Where's My Vibe`;
  const description = `Every venue in ${cityName} with an upcoming event, grouped by area, with a page for each showing what's on and this week's offers.`;
  return {
    title,
    description,
    alternates: { canonical: `/${city}/venues` },
    ...(data.venues.length < THIN_PAGE_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: `/${city}/venues`, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-image-v2.png'] },
  };
}

const SITE = 'https://wheresmyvibe.com';
/** Venue pages listed in the page's ItemList; the page itself links every one. */
const LISTED_VENUES = 100;

/** ItemList of the venue pages, A to Z, for search engines and assistants. */
function venueListSchema(venues: readonly SeoVenue[], city: string, cityName: string): Record<string, unknown> | null {
  const items = venues.slice(0, LISTED_VENUES);
  if (items.length === 0) return null;
  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: `Venues in ${cityName} with something on`,
    numberOfItems: items.length,
    itemListElement: items.map((venue, index) => ({
      '@type': 'ListItem',
      position: index + 1,
      name: venue.name,
      url: `${SITE}${venuePath(city, venue.slug)}`,
    })),
  };
}

function byArea(venues: SeoVenue[]): Array<{ area: string; venues: SeoVenue[] }> {
  const groups = new Map<string, SeoVenue[]>();
  for (const venue of venues) {
    const area = venue.area ?? OTHER_AREAS;
    groups.set(area, [...(groups.get(area) ?? []), venue]);
  }
  return [...groups.entries()]
    .sort(([a], [b]) => (a === OTHER_AREAS ? 1 : b === OTHER_AREAS ? -1 : a.localeCompare(b)))
    .map(([area, list]) => ({ area, venues: list }));
}

export default async function VenuesPage({ params }: Props) {
  const { city } = await params;
  const data = await loadVenues(city);
  if (!data) notFound();
  const { cfg, today, venues, eventCount } = data;
  const cityName = cfg.displayName;
  const answer = venues.length > 0
    ? `Where's My Vibe lists ${venues.length} venues in ${cityName} with ${eventCount} upcoming events between them, updated on ${formatLongDate(today)}.`
    : `Where's My Vibe has no venues with upcoming events in ${cityName} right now. The list is rebuilt every day.`;

  const itemList = venueListSchema(venues, city, cityName);

  return (
    <MarketingShell>
      {itemList && <JsonLd data={itemList} />}
      <SeoIntro heading={`Every venue in ${cityName} with something on`} answer={answer}>
        {MORE_LISTS_LIVE && (
          <p style={{ margin: '10px 0 0' }}>
            <Link href={`/${city}/events`} style={{ color: T.ink, fontSize: 13, textDecoration: 'underline' }}>
              All upcoming events in {cityName}
            </Link>
          </p>
        )}
      </SeoIntro>
      {byArea(venues).map((group) => (
        <section key={group.area} style={{ padding: '12px 16px 0' }}>
          <h2 style={{ fontSize: 14, fontWeight: 600, color: T.ink, margin: '0 0 6px' }}>{group.area}</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
            {group.venues.map((venue) => (
              <li key={venue.slug} style={{ padding: '4px 0', fontSize: 13, color: T.inkMuted }}>
                <Link href={venuePath(city, venue.slug)} style={{ color: T.ink, textDecoration: 'underline' }}>{venue.name}</Link>
                {' '}({venue.events.length})
              </li>
            ))}
          </ul>
        </section>
      ))}
      <div style={{ height: 24 }} />
    </MarketingShell>
  );
}
