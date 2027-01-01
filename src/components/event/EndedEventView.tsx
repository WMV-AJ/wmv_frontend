// "This event has ended": the page for an event address that is no longer
// listed. It names the venue and the night from the address itself
// ("antisocial-20-dec-2026-1"), then offers what is on next at the venue and
// in the city, so a visitor from search or an assistant has somewhere to go.
import Link from 'next/link';
import { ArrowLeft, MapPin, Navigation } from 'lucide-react';
import { MoreEventsBlock, SECTION_CLS, SuggestionRow } from '@/components/event/SuggestionRows';
import { keyDateLabel, parseEventKey } from '@/lib/event-link';
import { findVenue, pickMoreEvents, venueUpcoming } from '@/lib/more-events';
import { cityToday } from '@/lib/seo-events';
import { displayArea } from '@/lib/areas';
import { getCityEvents, getCityServerConfig } from '@/lib/server-data';
import { T } from '@/lib/theme/tokens';

function titleFromSlug(slug: string): string {
  return slug.split('-').filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join(' ');
}

const LINK_CLS = 'inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-[12px] font-semibold';
const LINK_STYLE = { border: '1px solid var(--wmv-rule, rgba(255,255,255,0.12))', color: 'inherit', textDecoration: 'none' };

export default async function EndedEventView({ city, eventKey }: { city: string; eventKey: string }) {
  const [cfg, rawEvents] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const parsed = parseEventKey(eventKey);
  const venueSlug = parsed?.venueSlug ?? '';
  const venue = venueSlug ? findVenue(venueSlug, rawEvents) : null;
  const venueName = venue?.name ?? (venueSlug ? titleFromSlug(venueSlug) : 'This venue');
  const area = venue?.area ? displayArea(venue.area) : null;
  const today = cityToday(cfg);
  const past = !!parsed && parsed.date < today;

  const next = venueSlug ? venueUpcoming(venueSlug, rawEvents, cfg) : [];
  const more = pickMoreEvents(
    { event_id: '', venue_name: venue?.name ?? '', venue_area: venue?.area ?? '', event_date: today },
    rawEvents, cfg, city,
  );
  // Nothing twice: the venue's own nights are listed above the city block.
  if (more) {
    const shown = new Set(next.map((r) => r.event_id));
    more.items = more.items.filter((r) => !shown.has(r.event_id));
  }
  const directions = venue?.lat != null && venue?.lng != null
    ? `https://www.google.com/maps/search/?api=1&query=${venue.lat},${venue.lng}`
    : null;

  return (
    // theme-dark and its own scroll area: Next serves a 404 without the root
    // layout's <html> class, and the page body does not scroll by itself
    // (as in src/app/not-found.tsx).
    <main className="theme-dark text-pale" style={{ position: 'fixed', inset: 0, overflowY: 'auto', background: T.bg }}>
      <div className="max-w-[640px] mx-auto px-4 pt-5 pb-12">
        <Link href={`/${city}`} className="inline-flex items-center gap-1.5 text-[13px] text-silver" style={{ textDecoration: 'none' }}>
          <ArrowLeft className="w-4 h-4" /> {cfg.displayName}
        </Link>

        <p className="mt-6 text-[11px] uppercase font-extrabold tracking-[0.18em] text-silver">
          {past ? 'Ended' : 'No longer listed'}{parsed ? ` · ${keyDateLabel(parsed.date)}` : ''}
        </p>
        <h1 className="mt-2 font-inter font-bold uppercase text-[26px] leading-[1.1] tracking-[-0.01em]">{venueName}</h1>
        <p className="mt-3 text-[14px] leading-relaxed text-silver">
          {past
            ? `This event has ended. Here is what is on next at ${venueName} and around ${cfg.displayName}.`
            : `This event is no longer listed: the venue may have changed or removed it. Here is what is on next at ${venueName} and around ${cfg.displayName}.`}
        </p>

        {(area || venue?.address) && (
          <p className="mt-4 flex items-start gap-2 text-[13px] leading-relaxed text-silver">
            <MapPin className="w-4 h-4 mt-0.5 flex-shrink-0" />
            <span>{venue?.address ?? area}</span>
          </p>
        )}
        {directions && (
          <a href={directions} target="_blank" rel="noopener noreferrer" className={`${LINK_CLS} mt-3`} style={LINK_STYLE}>
            <Navigation className="w-3.5 h-3.5" /> Directions
          </a>
        )}

        {next.length > 0 && (
          <div className="mt-8">
            <p className={SECTION_CLS} style={{ marginBottom: 4 }}>Next at {venueName}</p>
            {next.map((r) => <SuggestionRow key={r.event_id} r={r} city={city} />)}
          </div>
        )}

        {more && more.items.length > 0 ? (
          <MoreEventsBlock more={more} city={city} />
        ) : (
          <div className="flex flex-wrap gap-2 mt-8">
            <Link href={`/${city}/tonight`} className={LINK_CLS} style={LINK_STYLE}>Everything on tonight in {cfg.displayName}</Link>
            <Link href={`/${city}/this-weekend`} className={LINK_CLS} style={LINK_STYLE}>This weekend in {cfg.displayName}</Link>
          </div>
        )}

        <div className="flex flex-wrap gap-2 mt-4">
          <Link href={`/${city}/map`} className={LINK_CLS} style={LINK_STYLE}>Open the {cfg.displayName} map</Link>
        </div>
      </div>
    </main>
  );
}
