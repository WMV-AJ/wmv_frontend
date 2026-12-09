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

// Words that change the wording of an offer but not the offer.
const FILLER = new Set([
  'a', 'an', 'and', 'the', 'for', 'from', 'to', 'of', 'on', 'at', 'in', 'with', 'is', 'are', 'all',
  'available', 'charge', 'only', 'per', 'each', 'our', 'your', 'get', 'enjoy',
]);

const MONTH_WORD = /^(jan(uary)?|feb(ruary)?|mar(ch)?|apr(il)?|may|june?|july?|aug(ust)?|sept?(ember)?|oct(ober)?|nov(ember)?|dec(ember)?)$/;
const DAY_WORD = /^(mon|tue|tues|wed|thu|thur|thurs|fri|sat|sun)(day)?s?$|^(monday|tuesday|wednesday|thursday|friday|saturday|sunday)s?$/;

/** "December" and "Dec" are one word, "Fridays" and "Fri" another. */
function calendarWord(word: string): string {
  if (MONTH_WORD.test(word)) return word.slice(0, 3);
  if (DAY_WORD.test(word)) return word.slice(0, 3);
  return word;
}

/** Lower-case words with ordinals, thousands commas, ":00" and punctuation gone. */
function offerWords(value: string): string[] {
  return value
    .toLowerCase()
    .replace(/(\d),(\d{3})/g, '$1$2')
    .replace(/:00\b/g, '')
    .replace(/(\d+)(st|nd|rd|th)\b/g, '$1')
    .replace(/(\d)\s*(am|pm)\b/g, '$1 $2')
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map(calendarWord);
}

/** The days and times an offer is for, whatever the wording: "6:00 PM - 8:00 PM" = "6pm-8pm" = "6-8pm". */
function timingKey(timing: string | null): string {
  const words = offerWords(timing ?? '').filter((word) => !FILLER.has(word) && word !== 'pm' && word !== 'am');
  return [...new Set(words)].sort().join(' ');
}

function sameNumbers(a: readonly string[], b: readonly string[]): boolean {
  const numbers = (words: readonly string[]) => [...new Set(words.filter((w) => /^\d+$/.test(w)))].sort().join(' ');
  return numbers(a) === numbers(b);
}

/**
 * True when two descriptions are one offer worded twice: the same numbers
 * (prices, dates, times) and the shorter one's words all but contained in the
 * longer one's. "Full cover: ₹500 members • ₹1,000 guests" and "Full cover
 * charge: ₹500 for Members, ₹1,000 for Guests" match; ₹500 and ₹700 never do.
 */
function sameOffer(a: string, b: string): boolean {
  const wordsA = offerWords(a);
  const wordsB = offerWords(b);
  if (!sameNumbers(wordsA, wordsB)) return false;
  const setA = new Set(wordsA.filter((w) => !FILLER.has(w)));
  const setB = new Set(wordsB.filter((w) => !FILLER.has(w)));
  const [small, large] = setA.size <= setB.size ? [setA, setB] : [setB, setA];
  if (small.size < 2) return small.size === large.size && [...small].every((w) => large.has(w));
  const shared = [...small].filter((w) => large.has(w)).length;
  return shared / small.size >= 0.85;
}

/** Same days and times, or one of the two posts gave none. */
function sameTiming(a: string | null, b: string | null): boolean {
  const keyA = timingKey(a);
  const keyB = timingKey(b);
  return !keyA || !keyB || keyA === keyB;
}

interface OfferEntry extends VenueOffer {
  heading: string;
}

/**
 * Offers the venue posted with the given events, grouped under the names
 * people search by. A venue often posts one offer several times in different
 * words ("Free trials from 1st to 31st December", "... available from 1st to
 * 31st December"); those show once, in the longest wording, under the most
 * specific heading. Offers for different days or times are never merged.
 */
export function venueOffers(events: readonly SeoEvent[]): OfferGroup[] {
  const entries: OfferEntry[] = [];
  for (const event of events) {
    for (const deal of parseDeals(event.raw?.deals)) {
      const description = text(deal.description);
      if (!description) continue;
      const timing = text(deal.timing);
      const heading = OFFER_HEADINGS.find(([type]) => type === deal.type)?.[1] ?? OTHER_OFFERS;
      const twin = entries.find((entry) => sameTiming(entry.timing, timing) && sameOffer(entry.description, description));
      if (!twin) {
        entries.push({ heading, description, timing });
        continue;
      }
      if (description.length > twin.description.length) twin.description = description;
      twin.timing ??= timing;
      if (twin.heading === OTHER_OFFERS) twin.heading = heading;
    }
  }
  const order = [...new Set(OFFER_HEADINGS.map(([, heading]) => heading)), OTHER_OFFERS];
  return order
    .map((heading) => ({
      heading,
      offers: entries.filter((entry) => entry.heading === heading).map(({ description, timing }) => ({ description, timing })),
    }))
    .filter((group) => group.offers.length > 0);
}
