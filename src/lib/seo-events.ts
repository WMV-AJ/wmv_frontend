// Server-side helpers that turn raw backend event records into the lists the
// search-facing pages render as HTML (vibe, area, tonight, weekend, free).
// One place decides which records are good enough to show a crawler.
import type { CityServerConfig } from '@/lib/server-data';
import { displayArea } from '@/lib/areas';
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
  free: boolean;
  raw: any;
}

/** YYYY-MM-DD for "now" in the city. */
export function cityToday(cfg: CityServerConfig, now: Date = new Date()): string {
  return new Date(now.getTime() + cfg.utcOffsetHours * 60 * 60 * 1000).toISOString().slice(0, 10);
}

export function addDays(date: string, days: number): string {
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

/** Friday to Sunday of the weekend after `weekendDates(today)`. */
export function nextWeekendDates(today: string): string[] {
  const weekday = new Date(`${today}T00:00:00Z`).getUTCDay();
  // The Friday this weekend started (or starts) on; Sunday counts as the end of its own weekend.
  const thisFriday = addDays(today, weekday === 0 ? -2 : 5 - weekday);
  const friday = addDays(thisFriday, 7);
  return [friday, addDays(friday, 1), addDays(friday, 2)];
}

/** Today and the six days after it. */
export function weekDates(today: string): string[] {
  return Array.from({ length: 7 }, (_, i) => addDays(today, i));
}

/** "Sat 21 Nov to Sun 22 Nov", or one day when the list has one. */
export function formatSpan(dates: readonly string[]): string {
  return dates.length > 1 ? `${formatDay(dates[0])} to ${formatDay(dates[dates.length - 1])}` : formatDay(dates[0]);
}

/** The name people search a city by, where it differs from the one we display. */
const SEARCH_NAMES: Readonly<Record<string, string>> = { delhi: 'Delhi NCR' };

export function searchName(cfg: CityServerConfig): string {
  return SEARCH_NAMES[cfg.slug] ?? cfg.displayName;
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

function describePrice(raw: any, currency: string): { price: string | null; free: boolean } {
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
      area: displayArea(cleanText(raw.venue_area)) || null,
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

// ── Seasonal lists: New Year's Eve and Christmas ───────────────────────────

export type SeasonKind = 'new-years-eve' | 'christmas';

const NEW_YEAR_NAME = /new\s*year|\bnye\b/i;
const CHRISTMAS_NAME = /christmas|\bx-?mas\b|\bsanta\b|\bcarols?\b/i;
/** Names tied to one day ("Christmas Eve dinner"), so a different date on the record is the post's date, not the night's. */
const DAY_BOUND_NAME = /christmas (eve|day)|boxing day/i;

export interface SeasonalList {
  /** The year the dates fall in: 2026 for New Year's Eve 2026 into 2027. */
  year: number;
  dates: string[];
  /** Events on the season's own dates, the ones named for it first. */
  events: SeoEvent[];
  /** Christmas only: markets, workshops and parties named for it and held before the 24th. */
  earlier: SeoEvent[];
}

function namedFirst(events: SeoEvent[], pattern: RegExp): SeoEvent[] {
  return [...events].sort((a, b) => Number(pattern.test(b.name)) - Number(pattern.test(a.name)) || a.date.localeCompare(b.date));
}

/**
 * The season's events out of a city's upcoming list.
 *
 * Membership is by date. Venues announce New Year's Eve weeks ahead and about
 * one in five of those records carries the day it was posted, so a name alone
 * does not put an event on the 31st; and an event named for the other season
 * is left off these dates for the same reason.
 */
export function seasonalList(kind: SeasonKind, upcomingEvents: SeoEvent[], today: string): SeasonalList {
  const thisYear = Number(today.slice(0, 4));
  if (kind === 'new-years-eve') {
    const date = `${thisYear}-12-31`;
    const events = upcomingEvents.filter((e) => e.date === date && !CHRISTMAS_NAME.test(e.name));
    return { year: thisYear, dates: [date], events: namedFirst(events, NEW_YEAR_NAME), earlier: [] };
  }
  const year = today > `${thisYear}-12-26` ? thisYear + 1 : thisYear;
  const dates = [`${year}-12-24`, `${year}-12-25`, `${year}-12-26`];
  const events = upcomingEvents.filter((e) => dates.includes(e.date) && !NEW_YEAR_NAME.test(e.name));
  const earlier = upcomingEvents.filter(
    (e) => e.date < dates[0] && e.date >= `${year}-11-15` && CHRISTMAS_NAME.test(e.name)
      && !DAY_BOUND_NAME.test(e.name) && !NEW_YEAR_NAME.test(e.name),
  );
  return { year, dates, events: namedFirst(events, CHRISTMAS_NAME), earlier };
}

export interface AreaGroup {
  /** Null for the events left over once the named areas are taken out. */
  area: string | null;
  events: SeoEvent[];
}

/** Areas holding at least `min` events, largest first, then one group for the rest. */
export function groupByArea(events: SeoEvent[], min: number): AreaGroup[] {
  const perArea = new Map<string, SeoEvent[]>();
  for (const event of events) {
    if (!event.area) continue;
    perArea.set(event.area, [...(perArea.get(event.area) ?? []), event]);
  }
  const named = [...perArea.entries()]
    .filter(([, list]) => list.length >= min)
    .sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0]));
  const taken = new Set(named.flatMap(([, list]) => list));
  const rest = events.filter((event) => !taken.has(event));
  return [
    ...named.map(([area, list]): AreaGroup => ({ area, events: list })),
    ...(rest.length > 0 ? [{ area: null, events: rest }] : []),
  ];
}
