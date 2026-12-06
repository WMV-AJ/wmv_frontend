// Venues as the search-facing pages see them: one record per place, built
// from the events that are live today.
//
// A venue's address on the site is the venue part of its events' permanent
// keys ("phoenix-palladium" from "phoenix-palladium-4-dec-2026-1"). The
// backend freezes that part per place, so it does not change from day to day
// and two spellings of one venue share it.
import type { SeoEvent } from '@/lib/seo-events';

/** A venue page is indexed from this many upcoming events (owner's decision B, Dec 2026). */
export const VENUE_INDEX_MIN_EVENTS = 2;

const KEY_DATE_SUFFIX = /-\d{1,2}-[a-z]{3}-\d{4}-\d+$/;
const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const HANDLE_PATTERN = /^[a-z0-9._]{2,30}$/i;

export interface SeoVenue {
  slug: string;
  name: string;
  area: string | null;
  address: string | null;
  lat: number | null;
  lng: number | null;
  instagram: string | null;
  /** Every live event at the venue, past dates included, in date order. */
  events: SeoEvent[];
}

export function isVenueSlug(slug: string): boolean {
  return slug.length <= 64 && SLUG_PATTERN.test(slug);
}

/** The venue part of an event's permanent key, or null when the record has no key. */
export function venueSlugOf(raw: { event_slug?: unknown } | null | undefined): string | null {
  const key = typeof raw?.event_slug === 'string' ? raw.event_slug.trim() : '';
  if (!KEY_DATE_SUFFIX.test(key)) return null;
  const slug = key.replace(KEY_DATE_SUFFIX, '');
  return isVenueSlug(slug) ? slug : null;
}

export function venuePath(city: string, slug: string): string {
  return `/${city}/venue/${slug}`;
}

function text(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

function coordinate(value: unknown): number | null {
  const number = typeof value === 'number' ? value : Number.parseFloat(String(value ?? ''));
  return Number.isFinite(number) && number !== 0 ? number : null;
}

function handle(value: unknown): string | null {
  const cleaned = (text(value) ?? '').replace(/^@/, '');
  return HANDLE_PATTERN.test(cleaned) ? cleaned : null;
}

/** One record per venue, A to Z. Events without a permanent key belong to no venue page. */
export function groupVenues(events: readonly SeoEvent[]): SeoVenue[] {
  const bySlug = new Map<string, SeoVenue>();
  for (const event of events) {
    const slug = venueSlugOf(event.raw);
    if (!slug || !event.venue) continue;
    const venue = bySlug.get(slug);
    if (venue) {
      venue.events.push(event);
      venue.area ??= event.area;
      venue.address ??= text(event.raw?.venue_address);
      venue.instagram ??= handle(event.raw?.venue_final_instagram);
      continue;
    }
    bySlug.set(slug, {
      slug,
      name: event.venue,
      area: event.area,
      address: text(event.raw?.venue_address),
      lat: coordinate(event.raw?.venue_lat),
      lng: coordinate(event.raw?.venue_lng),
      instagram: handle(event.raw?.venue_final_instagram),
      events: [event],
    });
  }
  return [...bySlug.values()].sort((a, b) => a.name.localeCompare(b.name));
}

export function findVenue(events: readonly SeoEvent[], slug: string): SeoVenue | undefined {
  return groupVenues(events.filter((event) => venueSlugOf(event.raw) === slug))[0];
}

export interface VenueOffer {
  /** What the venue posted: "Drinks from AED 30". */
  description: string;
  /** "5PM-9PM", when the post gave one. */
  timing: string | null;
}

export interface OfferGroup {
  heading: string;
  offers: VenueOffer[];
}

// The names people add to a venue when they search: "stables happy hour",
// "yeda republic entry fee". Everything else sits under "Offers".
const OFFER_HEADINGS: ReadonlyArray<[string, string]> = [
  ['happy_hour', 'Happy hour'],
  ['ladies_night', "Ladies' night"],
  ['cover_charge', 'Entry'],
  ['free_entry', 'Entry'],
  ['table_minimum', 'Entry'],
];
const OTHER_OFFERS = 'Offers';

function parseDeals(raw: unknown): Array<Record<string, unknown>> {
  if (Array.isArray(raw)) return raw.filter((deal) => deal && typeof deal === 'object');
  if (typeof raw !== 'string') return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((deal) => deal && typeof deal === 'object') : [];
  } catch {
    return [];
  }
}

/** "6:00 PM - 8:00 PM", "6pm - 8pm" and "6-8pm" are one time slot written three ways. */
function timingKey(timing: string | null): string {
  return (timing ?? '').toLowerCase().replace(/:00/g, '').replace(/\bto\b|[–—]/g, '-').replace(/[ap]\.?m\.?|\s/g, '');
}

/** Offers the venue posted with the given events, grouped under the names people search by. */
export function venueOffers(events: readonly SeoEvent[]): OfferGroup[] {
  const groups = new Map<string, VenueOffer[]>();
  const seen = new Set<string>();
  for (const event of events) {
    for (const deal of parseDeals(event.raw?.deals)) {
      const description = text(deal.description);
      if (!description) continue;
      const timing = text(deal.timing);
      const heading = OFFER_HEADINGS.find(([type]) => type === deal.type)?.[1] ?? OTHER_OFFERS;
      const key = `${heading}|${description}|${timingKey(timing)}`.toLowerCase();
      if (seen.has(key)) continue;
      seen.add(key);
      groups.set(heading, [...(groups.get(heading) ?? []), { description, timing }]);
    }
  }
  const order = [...new Set(OFFER_HEADINGS.map(([, heading]) => heading)), OTHER_OFFERS];
  return order
    .filter((heading) => groups.has(heading))
    .map((heading) => ({ heading, offers: groups.get(heading) ?? [] }));
}
