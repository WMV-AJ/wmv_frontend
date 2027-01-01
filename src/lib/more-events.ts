// "More tonight / this weekend in {city}" for the event page.
//
// Three in four visits land on a single event page from search or an
// assistant, and most leave from it. This picks a handful of other events
// the visitor can open next, rendered on the server so the links are in the
// HTML for crawlers too: same area first, then same kind of night, then the
// rest of the city, never more than two from one venue.
import type { CityServerConfig } from '@/lib/server-data';
import { eventKey, parseEventKey } from '@/lib/event-link';
import { cityToday, onDates, toSeoEvents, upcoming, weekendDates, type SeoEvent } from '@/lib/seo-events';

/* eslint-disable @typescript-eslint/no-explicit-any */

export type MoreScope = 'tonight' | 'weekend' | 'week';

/** The fields the event page's suggestion rows read. */
export interface MoreEventRow {
  event_id: string;
  event_slug: string | null;
  event_name: string;
  event_date: string;
  event_time: string;
  venue_name: string;
  venue_name_original: string;
  venue_area: string;
  media_url_1: string;
  event_categories: any;
}

export interface MoreEvents {
  scope: MoreScope;
  cityName: string;
  items: MoreEventRow[];
  tonightHref: string;
  weekendHref: string;
}

const MAX_ITEMS = 6;
const MAX_PER_VENUE = 2;
/** A window with fewer events than this falls through to the next one. */
const MIN_FOR_SCOPE = 3;

const DAY_MS = 24 * 60 * 60 * 1000;

function nextDays(today: string, count: number): string[] {
  const start = new Date(`${today}T00:00:00Z`).getTime();
  return Array.from({ length: count }, (_, i) => new Date(start + i * DAY_MS).toISOString().slice(0, 10));
}

/** event_categories as an array; the backend sometimes sends it as JSON text. */
function categoryList(raw: any): any[] {
  let cats = raw?.event_categories;
  if (typeof cats === 'string') {
    try { cats = JSON.parse(cats); } catch { return []; }
  }
  return Array.isArray(cats) ? cats : [];
}

function primaryCategories(raw: any): string[] {
  const cats = categoryList(raw);
  return cats.map((c: any) => (typeof c?.primary === 'string' ? c.primary.toLowerCase() : '')).filter(Boolean);
}

/** Minutes after midnight for each clock time in the text, in order. */
function clockTimes(text: string): number[] {
  const out: number[] = [];
  for (const m of text.matchAll(/(\d{1,2})(?::(\d{2}))?\s*(am|pm)/gi)) {
    let h = Number(m[1]) % 12;
    if (m[3].toLowerCase() === 'pm') h += 12;
    out.push(h * 60 + (m[2] ? Number(m[2]) : 0));
  }
  return out;
}

/**
 * True when an event listed for today is already over at `nowMinutes`
 * (city time): its end has passed, or, with only a start, it began more
 * than four hours ago. An end earlier than the start runs past midnight
 * and is not over. Unknown times count as not over.
 */
export function isOverToday(eventTime: unknown, nowMinutes: number): boolean {
  if (typeof eventTime !== 'string') return false;
  const times = clockTimes(eventTime);
  if (times.length === 0) return false;
  const endOnly = times.length === 1 && /^\s*(until|till|-|–)/i.test(eventTime);
  if (times.length >= 2 || endOnly) {
    const end = times.length >= 2 ? times[1] : times[0];
    const start = times.length >= 2 ? times[0] : -1;
    if (start >= 0 && end < start) return false;
    return nowMinutes > end;
  }
  return nowMinutes > times[0] + 4 * 60;
}

function norm(value: unknown): string {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function toRow(e: SeoEvent): MoreEventRow {
  const r = e.raw ?? {};
  return {
    event_id: String(r.event_id ?? e.id),
    event_slug: typeof r.event_slug === 'string' ? r.event_slug : null,
    event_name: e.name,
    event_date: e.date,
    event_time: typeof r.event_time === 'string' ? r.event_time : '',
    venue_name: r.venue_name ?? '',
    venue_name_original: r.venue_name_original ?? r.venue_name ?? '',
    venue_area: e.area ?? '',
    media_url_1: typeof r.media_url_1 === 'string' ? r.media_url_1 : '',
    event_categories: categoryList(r),
  };
}

/** Which windows to try, in order, for an event on `eventDate`. */
function scopeOrder(eventDate: string, today: string, weekend: string[]): MoreScope[] {
  if (eventDate !== today && weekend.includes(eventDate)) return ['weekend', 'tonight', 'week'];
  return ['tonight', 'weekend', 'week'];
}

/**
 * Other events to open from this one, or null when the city has nothing
 * else coming up. `rawEvents` is the city's list from getCityEvents.
 */
export function pickMoreEvents(
  current: any,
  rawEvents: readonly any[],
  cfg: CityServerConfig,
  city: string,
  now: Date = new Date(),
): MoreEvents | null {
  const today = cityToday(cfg, now);
  const weekend = weekendDates(today);
  const currentId = String(current?.event_id ?? current?.id ?? '');
  const currentVenue = norm(current?.venue_name);
  const currentName = norm(current?.event_name);
  const currentArea = norm(current?.venue_area);
  const currentCats = new Set(primaryCategories(current));

  const cityNow = new Date(now.getTime() + cfg.utcOffsetHours * 3_600_000);
  const nowMinutes = cityNow.getUTCHours() * 60 + cityNow.getUTCMinutes();
  const pool = upcoming(toSeoEvents([...rawEvents], cfg), today).filter((e) => {
    if (e.id === currentId) return false;
    if (e.date === today && isOverToday(e.raw?.event_time, nowMinutes)) return false;
    // The same night posted again under another record.
    return !(norm(e.venue) === currentVenue && norm(e.name) === currentName);
  });

  const windows: Record<MoreScope, string[]> = { tonight: [today], weekend, week: nextDays(today, 7) };
  const eventDate = typeof current?.event_date === 'string' ? current.event_date.slice(0, 10) : '';
  let scope: MoreScope = 'week';
  let candidates: SeoEvent[] = [];
  for (const s of scopeOrder(eventDate, today, weekend)) {
    candidates = onDates(pool, windows[s]);
    scope = s;
    if (candidates.length >= MIN_FOR_SCOPE) break;
  }
  if (candidates.length === 0) return null;

  // Same area counts most, then the same kind of night; ties keep date order.
  const score = (e: SeoEvent): number =>
    (currentArea && norm(e.area) === currentArea ? 2 : 0) +
    (primaryCategories(e.raw).some((c) => currentCats.has(c)) ? 1 : 0);
  const ranked = candidates
    .map((e, i) => ({ e, i, s: score(e) }))
    .sort((a, b) => b.s - a.s || a.i - b.i)
    .map((x) => x.e);

  const perVenue = new Map<string, number>();
  const items: MoreEventRow[] = [];
  for (const e of ranked) {
    const venue = norm(e.venue);
    const seen = perVenue.get(venue) ?? 0;
    if (seen >= MAX_PER_VENUE) continue;
    perVenue.set(venue, seen + 1);
    items.push(toRow(e));
    if (items.length >= MAX_ITEMS) break;
  }

  return {
    scope,
    cityName: cfg.displayName,
    items,
    tonightHref: `/${city}/tonight`,
    weekendHref: `/${city}/this-weekend`,
  };
}

/** True when the record belongs to the venue with this key slug ("antisocial"). */
function atVenue(raw: any, venueSlug: string): boolean {
  const key = eventKey(raw);
  return !!key && parseEventKey(key)?.venueSlug === venueSlug;
}

/** What the city's list says about a venue, from any of its records; null when it has none listed. */
export function findVenue(venueSlug: string, rawEvents: readonly any[]): {
  name: string; area: string | null; address: string | null; lat: number | null; lng: number | null;
} | null {
  const raw = rawEvents.find((r) => atVenue(r, venueSlug));
  if (!raw) return null;
  const num = (v: unknown): number | null => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
  return {
    name: raw.venue_name_original || raw.venue_name || venueSlug,
    area: typeof raw.venue_area === 'string' && raw.venue_area.trim() ? raw.venue_area.trim() : null,
    address: typeof raw.venue_address === 'string' && raw.venue_address.trim() ? raw.venue_address.trim() : null,
    lat: num(raw.venue_lat),
    lng: num(raw.venue_lng),
  };
}

/** The venue's next listed events (up to `limit`), nothing already over today. */
export function venueUpcoming(
  venueSlug: string,
  rawEvents: readonly any[],
  cfg: CityServerConfig,
  limit = 3,
  now: Date = new Date(),
): MoreEventRow[] {
  const today = cityToday(cfg, now);
  const cityNow = new Date(now.getTime() + cfg.utcOffsetHours * 3_600_000);
  const nowMinutes = cityNow.getUTCHours() * 60 + cityNow.getUTCMinutes();
  return upcoming(toSeoEvents(rawEvents.filter((r) => atVenue(r, venueSlug)), cfg), today)
    .filter((e) => !(e.date === today && isOverToday(e.raw?.event_time, nowMinutes)))
    .slice(0, limit)
    .map(toRow);
}
