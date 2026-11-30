import { displayArea } from '@/lib/areas';
import { cleanEventMedia } from '@/lib/media-url';

/**
 * A raw event record made fit to show: usable media links and the area's
 * display name. For the routes that hand a single event (and its suggestions)
 * to the event page, so it agrees with the list.
 */
export function cleanEventRecord<T>(record: T): T {
  const cleaned = cleanEventMedia(record);
  if (!cleaned || typeof cleaned !== 'object') return cleaned;
  const out = cleaned as Record<string, unknown>;
  if (typeof out.venue_area === 'string') out.venue_area = displayArea(out.venue_area);
  return cleaned;
}
