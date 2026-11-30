/**
 * A date further out than this is treated as a mistake in the source, not a
 * real listing: one Mumbai comedy night arrived dated 4 Dec 2029 and sat at the
 * end of every "all dates" list. Tours are announced about a year ahead at most.
 */
const MAX_DAYS_AHEAD = 548; // about 18 months

/** False only for a parseable date more than 18 months from now. */
export function isPlausibleEventDate(eventDate: unknown, now: Date = new Date()): boolean {
  if (typeof eventDate !== 'string' || !eventDate) return true;
  const time = new Date(eventDate).getTime();
  if (Number.isNaN(time)) return true;
  return time - now.getTime() <= MAX_DAYS_AHEAD * 24 * 60 * 60 * 1000;
}
