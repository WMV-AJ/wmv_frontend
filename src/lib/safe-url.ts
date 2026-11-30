/**
 * Link fields in event data are free text. `website_social` holds a phone
 * number on about a third of events, and the pages used to put `https://` in
 * front of whatever was there, producing links such as `https://+971 4 440 1010`.
 * These helpers decide what a value really is before it becomes a link.
 */

const HOSTNAME = /^[a-z0-9-]+(\.[a-z0-9-]+)+$/i;
const PHONE = /\+?\d[\d\s().-]{5,}\d/;

/** A web address that can be opened, or null. Adds https:// to bare domains. */
export function toSafeUrl(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const raw = value.trim();
  if (!raw || /\s/.test(raw)) return null;
  const withProtocol = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
    if (!HOSTNAME.test(url.hostname)) return null;
    // The last label must contain a letter: rules out "971.50" style numbers.
    const lastLabel = url.hostname.split('.').pop() ?? '';
    if (!/[a-z]/i.test(lastLabel)) return null;
    return url.href;
  } catch {
    return null;
  }
}

/** A `tel:` link for the first phone number in the text, or null. */
export function toPhoneHref(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null;
  const match = PHONE.exec(String(value));
  if (!match) return null;
  const digits = match[0].replace(/[^\d+]/g, '');
  return digits.replace(/\D/g, '').length >= 7 ? `tel:${digits}` : null;
}

/** Phone number for display: "971503326832" becomes "+971503326832". */
export function formatPhone(value: unknown): string {
  const text = String(value ?? '').trim();
  return /^\d{11,13}$/.test(text) ? `+${text}` : text;
}

/** A link without its protocol, "www." or trailing slash, for showing as text. */
export function displayUrl(url: string): string {
  return url.replace(/^https?:\/\/(www\.)?/i, '').replace(/\/$/, '');
}
