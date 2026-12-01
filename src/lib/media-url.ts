/**
 * One place that decides whether a stored media value can be shown.
 *
 * Used by every route that hands events to the page (the list, a venue's
 * events, a single event), so a poster cannot work on the list and be missing
 * on the event page, which is what happened to BookMyShow posters.
 */

/**
 * Buckets whose files can no longer be read. `wmv-ig-images` sits on a Google
 * project with billing disabled and answers 403 for every file; uploads moved
 * to `wmv-ig-images-aj` on 2026-12-01. Treating these links as "no image"
 * shows the placeholder at once instead of firing a request that always fails.
 * Remove the entry if that bucket ever comes back.
 */
const DEAD_MEDIA_PREFIXES = ['https://storage.googleapis.com/wmv-ig-images/'];

/**
 * Some ticketing rows (BookMyShow) store the poster as a JSON string,
 * `{"url":"https://…"}`, instead of the URL itself. Unwrap those so the
 * image renders; anything that is not a usable http(s) URL becomes null.
 */
export function cleanMediaUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  let url = value.trim();
  if (url.startsWith('{')) {
    try {
      const parsed: unknown = JSON.parse(url);
      const inner = typeof parsed === 'object' && parsed !== null ? (parsed as { url?: unknown }).url : null;
      url = typeof inner === 'string' ? inner.trim() : '';
    } catch {
      return null;
    }
  }
  if (!/^https?:\/\//i.test(url)) return null;
  if (DEAD_MEDIA_PREFIXES.some((prefix) => url.startsWith(prefix))) return null;
  return url;
}

export interface MediaItem {
  url: string;
  type: string | null;
}

/**
 * The usable files of an event, in stored order, each with its type. A dead or
 * malformed link is skipped rather than left as a gap, so an event whose first
 * files were lost still shows the one that survives.
 */
export function usableMedia(urls: unknown[], types: unknown[]): MediaItem[] {
  const items: MediaItem[] = [];
  urls.forEach((value, index) => {
    const url = cleanMediaUrl(value);
    if (!url || items.some((item) => item.url === url)) return;
    const type = types[index];
    items.push({ url, type: typeof type === 'string' ? type : null });
  });
  return items;
}

const MEDIA_SLOTS = [1, 2, 3] as const;

/**
 * Clean the media fields of a raw event record; other fields pass through
 * untouched. The usable files are moved up into the numbered slots in order,
 * so a page that reads `media_url_1` gets the first file that still loads.
 */
export function cleanEventMedia<T>(record: T): T {
  if (!record || typeof record !== 'object') return record;
  const out: Record<string, unknown> = { ...(record as Record<string, unknown>) };
  const listed = Array.isArray(out.media_urls) && out.media_urls.length > 0;
  const media = listed
    ? usableMedia(out.media_urls as unknown[], Array.isArray(out.media_types) ? out.media_types : [])
    : usableMedia(MEDIA_SLOTS.map((n) => out[`media_url_${n}`]), MEDIA_SLOTS.map((n) => out[`media_type_${n}`]));
  MEDIA_SLOTS.forEach((n, index) => {
    const item = media[index];
    if (`media_url_${n}` in out) out[`media_url_${n}`] = item?.url ?? null;
    if (item && `media_type_${n}` in out) out[`media_type_${n}`] = item.type ?? out[`media_type_${n}`];
  });
  if (Array.isArray(out.media_urls)) {
    out.media_urls = media.map((item) => item.url);
    if (Array.isArray(out.media_types)) out.media_types = media.map((item) => item.type);
  }
  return out as T;
}
