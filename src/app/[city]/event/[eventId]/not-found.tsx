// Shown when an event address answers 404: either it never existed, or the
// event is no longer listed. For the second, the visitor came for a night at
// a venue (often from Google or ChatGPT), so instead of a dead end the page
// names the venue and the date, says the event has ended, and lists what is
// on next there and in the city. The status stays 404, so search engines
// drop the address; the links on the page are what the visitor can use.
import { headers } from 'next/headers';
import GenericNotFound from '@/app/not-found';
import EndedEventView from '@/components/event/EndedEventView';
import { EVENT_PATH_HEADER, isEventKey } from '@/lib/event-link';
import { findEvent } from '@/lib/server-data';

export default async function EventNotFound() {
  const path = (await headers()).get(EVENT_PATH_HEADER) ?? '';
  const m = path.match(/^\/([a-z0-9-]+)\/event\/([^/]+)\/?$/);
  if (!m) return <GenericNotFound />;
  const city = m[1];
  let key = m[2];
  try { key = decodeURIComponent(key); } catch { /* keep as sent */ }
  if (!isEventKey(key)) return <GenericNotFound />;
  const found = await findEvent(city, key);
  if (found.status !== 'ended') return <GenericNotFound />;
  return <EndedEventView city={city} eventKey={key} />;
}
