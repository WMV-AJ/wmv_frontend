// Server-side helpers that turn raw backend event records into the lists the
// search-facing pages render as HTML (vibe, area, tonight, weekend, free).
// One place decides which records are good enough to show a crawler.
import type { CityServerConfig } from '@/lib/server-data';
import { rowAreaLabel, townOf, type NcrTown } from '@/lib/areas';
import { isPlausibleEventDate } from '@/lib/event-date';
import { isMisplacedForeignEvent, isZeroDollarPrice } from '@/lib/price';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** Records below this confidence are too often wrong dates or non-events. */
const MIN_CONFIDENCE = 90;
/** A list page with fewer events than this is not worth indexing. */
export const THIN_PAGE_MIN_EVENTS = 5;

const DAY_MS = 24 * 60 * 60 * 1000;

export interface SeoEvent {
  id: string;
  name: string;
  venue: string | null;
  area: string | null;
  date: string;
  time: string | null;
  price: string | null;
  /** The venue itself wrote free entry (its own post). Only these count as free. */
  free: boolean;
  /**
   * Priced "Free" on a ticket site. On District and similar sites that usually
   * means free to book, with a cover or minimum spend at the door, so it is
   * never called "free entry" and never counted as free.
   */
  freeOnTicketSite: boolean;
  /** Delhi NCR town from the backend (null when absent). */
  town: NcrTown | null;
  raw: any;
}

/** YYYY-MM-DD for "now" in the city. */
export function cityToday(cfg: CityServerConfig, now: Date = new Date()): string {
  return new Date(now.getTime() + cfg.utcOffsetHours * 60 * 60 * 1000).toISOString().slice(0, 10);
}

function addDays(date: string, days: number): string {
  return new Date(new Date(`${date}T00:00:00Z`).getTime() + days * DAY_MS).toISOString().slice(0, 10);
}

/** The dates that make up "this weekend" as seen from `today`: Fri to Sun, or what is left of it. */
export function weekendDates(today: string): string[] {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay(); // 0 Sun … 6 Sat
  if (weekday === 0) return [today];
  if (weekday === 6) return [today, addDays(today, 1)];
  const friday = addDays(today, 5 - weekday);
  return [friday, addDays(friday, 1), addDays(friday, 2)];
}

function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const text = value.trim();
  return text && text.toLowerCase() !== 'none' && text.toLowerCase() !== 'null' ? text : null;
}

/** A real clock time or range; drops values that are dates or labels like "All Day". */
function cleanTime(value: unknown): string | null {
  const text = cleanText(value);
  return text && /\d{1,2}(:\d{2})?\s*(am|pm)/i.test(text) ? text : null;
}

const FREE_PATTERN = /\bfree entry\b|\bentry free\b|^free$/i;

function describePrice(raw: any, currency: string): { price: string | null; free: boolean; freeOnTicketSite: boolean } {
  const result = describeListedPrice(raw, currency);
  // A ticket site's "Free" is the site's field, not the venue's words.
  if (result.free && String(raw?.source_type || '').toLowerCase().startsWith('website_')) {
    return { price: 'Listed as free', free: false, freeOnTicketSite: true };
  }
  return { ...result, freeOnTicketSite: false };
}

function describeListedPrice(raw: any, currency: string): { price: string | null; free: boolean } {
  const ticket = cleanText(typeof raw.ticket_price === 'number' ? String(raw.ticket_price) : raw.ticket_price);
  const offers = cleanText(raw.special_offers);
  if ((ticket && FREE_PATTERN.test(ticket)) || (offers && FREE_PATTERN.test(offers))) {
    return { price: 'Free entry', free: true };
  }
  if (!ticket) return { price: null, free: false };
  if (isZeroDollarPrice(ticket)) return { price: 'Free entry', free: true };
  const amount = Number(ticket);
  // A bare 0 is usually a missing price, not a confirmed free night.
  if (Number.isFinite(amount)) return { price: amount > 0 ? `${currency} ${amount}` : null, free: false };
  // Add the currency unless the text already names one: "250 onwards" used to
  // go out bare because it contains letters.
  return { price: /^(aed|inr|usd|rs\.?|₹|\$|free)/i.test(ticket) ? ticket : `${currency} ${ticket}`, free: false };
}

/**
 * Records fit to show: named, dated, confident, and listed once.
 * A venue often posts the same night as several stories, so duplicates are
 * collapsed on venue + name + date.
 */
export function toSeoEvents(events: any[], cfg: CityServerConfig): SeoEvent[] {
  const seen = new Set<string>();
  const result: SeoEvent[] = [];
  for (const raw of events) {
    const id = raw?.event_id ?? raw?.id;
    const name = cleanText(raw?.event_name);
    const date = cleanText(raw?.event_date)?.slice(0, 10);
    if (id == null || !name || !date) continue;
    if (Number(raw.confidence_score) < MIN_CONFIDENCE) continue;
    if (isMisplacedForeignEvent(raw)) continue;
    const venue = cleanText(raw.venue_name);
    const key = `${venue ?? ''}|${name}|${date}`.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    result.push({
      id: String(id),
      name,
      venue,
      area: rowAreaLabel({ venue_area: cleanText(raw.venue_area), venue_town: raw.venue_town }) || null,
      town: townOf(raw),
      date,
      time: cleanTime(raw.event_time),
      ...describePrice(raw, cfg.currency),
      raw,
    });
  }
  return result.sort((a, b) => a.date.localeCompare(b.date));
}

export function upcoming(events: SeoEvent[], today: string): SeoEvent[] {
  return events.filter((e) => e.date >= today && isPlausibleEventDate(e.date));
}

export function onDates(events: SeoEvent[], dates: readonly string[]): SeoEvent[] {
  return events.filter((e) => dates.includes(e.date));
}

/** "Sat 21 Nov" from "2026-11-21". */
export function formatDay(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC',
  });
}

/** "21 November 2026" from "2026-11-21". */
export function formatLongDate(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC',
  });
}


/**
 * Where a city's listings come from, in words. Delhi is ticketing sites only,
 * and every page used to say "read from venues' own Instagram posts".
 */
/* eslint-disable-next-line @typescript-eslint/no-explicit-any */
export function describeSources(rawEvents: readonly any[]): string {
  let instagram = false;
  let websites = false;
  for (const row of rawEvents) {
    const source = String(row?.source_type ?? '').toLowerCase();
    if (source.startsWith('instagram')) instagram = true;
    else if (source.startsWith('website')) websites = true;
    if (instagram && websites) break;
  }
  if (instagram && websites) return "venues' Instagram posts and ticketing sites";
  if (websites) return 'ticketing sites';
  if (instagram) return "venues' own Instagram posts";
  return "venues' posts and ticketing sites";
}

// ── Evergreen list windows and categories ─────────────────────────────────

/** `date` moved by `days` (YYYY-MM-DD). */
export function shiftDate(date: string, days: number): string {
  return addDays(date, days);
}

/** `count` consecutive dates from `start`. */
export function dateRange(start: string, count: number): string[] {
  return Array.from({ length: count }, (_, i) => addDays(start, i));
}

/** The event's category pairs, whether the API sent an array or JSON text. */
function categoryPairs(raw: any): Array<{ primary: string; secondary: string }> {
  let value = raw?.event_categories;
  if (typeof value === 'string') {
    try { value = JSON.parse(value); } catch { return []; }
  }
  if (!Array.isArray(value)) return [];
  return value.map((c: any) => ({ primary: String(c?.primary ?? ''), secondary: String(c?.secondary ?? '') }));
}

interface CategoryRule {
  primaries?: readonly string[];
  secondaries?: readonly string[];
  /** Matched against the event name only, so a venue blurb cannot pull an event in. */
  nameWords?: RegExp;
}

function matchesRule(raw: any, rule: CategoryRule): boolean {
  const pairs = categoryPairs(raw);
  const p = new Set(pairs.map((c) => c.primary.toLowerCase()));
  const s = new Set(pairs.map((c) => c.secondary.toLowerCase()));
  if (rule.primaries?.some((x) => p.has(x.toLowerCase()))) return true;
  if (rule.secondaries?.some((x) => s.has(x.toLowerCase()))) return true;
  return !!rule.nameWords && typeof raw?.event_name === 'string' && rule.nameWords.test(raw.event_name);
}

/** Category filters for the evergreen pages (EVERGREEN_PAGES_2027-01.md §3). */
export const CATEGORY_RULES = {
  concerts: { secondaries: ['Concert'], nameWords: /\bconcerts?\b|\bin concert\b|\blive in concert\b/i },
  comedy: {
    primaries: ['Standup Comedy', 'Comedy Night'],
    secondaries: ['Standup', 'Standup Comedy', 'Stand up', 'Comedy Show', 'Comedy Night', 'Comedy', 'Adult Comedy', 'Musical Stand-up', 'Improv', 'Trial Show'],
    nameWords: /\bstand[- ]?up\b|\bcomedy\b/i,
  },
  parties: {
    primaries: ['Club Night'],
    secondaries: ['DJ Set', 'DJ Night', 'Guest DJ', 'Live DJ', 'DJ Experience', 'Theme Party', 'Party', 'Techno Night', 'Live DJ & Dance Floor'],
  },
} as const satisfies Record<string, CategoryRule>;

export type CategoryKey = keyof typeof CATEGORY_RULES;

export function inCategory(event: SeoEvent, key: CategoryKey): boolean {
  return matchesRule(event.raw, CATEGORY_RULES[key]);
}

/** Events in the next 7 days: the count the area pages' thin-page rule uses, in the page and in the sitemap. */
export function nextWeek(events: SeoEvent[], today: string): SeoEvent[] {
  return onDates(events, dateRange(today, 7));
}

/** Search name for a city: Delhi is searched as "Delhi NCR". */
export function citySearchName(slug: string, displayName: string): string {
  return slug === 'delhi' ? 'Delhi NCR' : displayName;
}
