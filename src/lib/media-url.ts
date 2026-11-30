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

const MEDIA_FIELDS = ['media_url_1', 'media_url_2', 'media_url_3'] as const;

/** Clean the media fields of a raw event record; other fields pass through untouched. */
export function cleanEventMedia<T>(record: T): T {
  if (!record || typeof record !== 'object') return record;
  const out: Record<string, unknown> = { ...(record as Record<string, unknown>) };
  for (const field of MEDIA_FIELDS) {
    if (field in out) out[field] = cleanMediaUrl(out[field]);
  }
  if (Array.isArray(out.media_urls)) {
    out.media_urls = out.media_urls.map(cleanMediaUrl);
  }
  return out as T;
}
