// One place that decides what an event's address is.
//
// An event's number changes on every daily rebuild, so a link built from it
// dies within a day. The backend also gives every event a permanent key made
// of venue, date and a number ("phoenix-palladium-4-dec-2026-1"), and that is
// what links use. The number stays as the fallback for a record that has no
// key yet; the event page accepts both and forwards a number to the key.

interface Linkable {
  event_slug?: unknown;
  event_id?: unknown;
  id?: unknown;
}

const KEY_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const NUMBER_PATTERN = /^\d+$/;

/** True for an old numeric event address. */
export function isEventNumber(key: string): boolean {
  return NUMBER_PATTERN.test(key);
}

/** True for anything the event page should try to look up. */
export function isEventKey(key: string): boolean {
  return key.length <= 80 && KEY_PATTERN.test(key);
}

/** The key to put in a link: the permanent one when the record has it, else its number. */
export function eventKey(event: Linkable | null | undefined): string | null {
  if (!event) return null;
  const slug = typeof event.event_slug === 'string' ? event.event_slug.trim() : '';
  if (slug && isEventKey(slug)) return slug;
  const number = event.event_id ?? event.id;
  if (number == null || number === '') return null;
  return String(number);
}

/** `/dubai/event/phoenix-palladium-4-dec-2026-1`, or null when the record cannot be linked. */
export function eventPath(city: string, event: Linkable | null | undefined): string | null {
  const key = eventKey(event);
  return key ? `/${city}/event/${encodeURIComponent(key)}` : null;
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];

/**
 * True when a permanent key ("m-bar-10-dec-2026-1") names a day before the
 * city's today. False for a number, or a key whose date cannot be read.
 */
export function hasEventDatePassed(key: string, utcOffsetHours: number, now: Date = new Date()): boolean {
  const m = key.match(/-(\d{1,2})-([a-z]{3})-(\d{4})-\d+$/);
  if (!m) return false;
  const month = MONTHS.indexOf(m[2]);
  if (month < 0) return false;
  const day = `${m[3]}-${String(month + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`;
  const cityToday = new Date(now.getTime() + utcOffsetHours * 3_600_000).toISOString().slice(0, 10);
  return day < cityToday;
}

/** Request header (set in middleware) that tells an event page's not-found view which address was asked for. */
export const EVENT_PATH_HEADER = 'x-wmv-event-path';

const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * The parts of a permanent key: "antisocial-20-dec-2026-1" gives venue slug
 * "antisocial" and date 2026-12-20. Null for a number or any other shape.
 */
export function parseEventKey(key: string): { venueSlug: string; date: string } | null {
  const m = key.match(/^(.+)-(\d{1,2})-([a-z]{3})-(\d{4})-\d+$/);
  if (!m) return null;
  const month = MONTHS.indexOf(m[3]);
  if (month < 0) return null;
  return { venueSlug: m[1], date: `${m[4]}-${String(month + 1).padStart(2, '0')}-${m[2].padStart(2, '0')}` };
}

/** "Sat 20 Dec" from 2026-12-20. */
export function keyDateLabel(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  return `${['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d.getUTCDay()]} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]}`;
}
