// ── schema.org JSON-LD builders ──────────────────────────────────────
// Server-side only. Consumed by the server page wrappers via <JsonLd/>.
import { eventPath } from '@/lib/event-link';

const BASE = 'https://wheresmyvibe.com';

/* eslint-disable @typescript-eslint/no-explicit-any */

/** "+04:00" style offset string from a fractional UTC offset (5.5 → "+05:30"). */
function offsetString(utcOffsetHours: number): string {
  const sign = utcOffsetHours < 0 ? '-' : '+';
  const abs = Math.abs(utcOffsetHours);
  const h = Math.floor(abs);
  const m = Math.round((abs - h) * 60);
  return `${sign}${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** "18:00" from one clock time ("6 PM", "6:00 pm"); null if it is not one. */
function clockTime(text: string): string | null {
  const m = text.match(/^\s*(\d{1,2})(?::(\d{2}))?\s*(AM|PM)\s*$/i);
  if (!m) return null;
  const hour = parseInt(m[1], 10);
  if (hour < 1 || hour > 12) return null;
  const h = (hour % 12) + (m[3].toUpperCase() === 'PM' ? 12 : 0);
  return `${String(h).padStart(2, '0')}:${m[2] ?? '00'}`;
}

/** Parse "6:00 PM" out of strings like "6:00 PM - 9:00 PM"; null if unparseable. */
function parseStartTime(eventTime: unknown): string | null {
  if (typeof eventTime !== 'string') return null;
  const m = eventTime.match(/(\d{1,2})(?::(\d{2}))?\s*(AM|PM)/i);
  return m ? clockTime(m[0]) : null;
}

/** "22:00" from "6:00 PM - 10:00 PM". Null for "onwards", "- Late" or anything that is not two clock times. */
function parseEndTime(eventTime: unknown): string | null {
  if (typeof eventTime !== 'string') return null;
  const parts = eventTime.split(/\s*[-–—]\s*|\s+to\s+/i);
  if (parts.length !== 2 || !clockTime(parts[0])) return null;
  return clockTime(parts[1]);
}

/** The day after a YYYY-MM-DD date. */
function nextDay(date: string): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

const COUNTRY_CODES: Record<string, string> = { uae: 'AE', 'united arab emirates': 'AE', india: 'IN' };

/** "AE" for "UAE": search engines read the two-letter code. Unknown names pass through. */
function countryCode(country: string): string {
  return COUNTRY_CODES[country.trim().toLowerCase()] ?? country;
}

/**
 * Ticket price as the record gives it: "499", "79.00 AED", "₹1,000 onwards", "Free".
 * A currency written in the price wins over the city one.
 * Null for anything else ("Varies", "2 for 1"), so nothing is invented.
 */
function parsePrice(raw: unknown): { amount: number; from: boolean; currency: string | null } | null {
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? { amount: raw, from: false, currency: null } : null;
  if (typeof raw !== 'string') return null;
  const text = raw.trim();
  if (/^free(\s+entry)?$/i.test(text)) return { amount: 0, from: false, currency: null };
  const code = '(AED|INR|USD|EUR|GBP)';
  const m = text.match(new RegExp(`^(?:${code}\\s*|(₹|Rs\\.?)\\s*)?(\\d[\\d,]*(?:\\.\\d+)?)\\s*${code}?\\s*(onwards|\\+)?$`, 'i'));
  if (!m) return null;
  const amount = Number(m[3].replace(/,/g, ''));
  if (!Number.isFinite(amount)) return null;
  const currency = (m[1] || m[4])?.toUpperCase() ?? (m[2] ? 'INR' : null);
  return { amount, from: Boolean(m[5]), currency };
}

/** The venue's post or ticket page, when the record has a real web address for it. */
function offerUrl(event: any): string | null {
  for (const candidate of [event.swipe_link_url, event.website_social]) {
    if (typeof candidate === 'string' && /^https?:\/\/[^\s|]+$/i.test(candidate.trim())) return candidate.trim();
  }
  return null;
}

/** What the event page shows as its details, trimmed for a search result. */
function eventDescription(event: any): string | null {
  const notes = typeof event.analysis_notes === 'string' ? event.analysis_notes.replace(/\s+/g, ' ').trim() : '';
  if (!notes) return null;
  return notes.length > 300 ? `${notes.slice(0, 297).replace(/\s+\S*$/, '')}…` : notes;
}

/** City facts the markup needs. Pass the server registry's (getCityServerConfig): the static config only knows Dubai and Bangalore. */
export interface SchemaCity {
  slug: string;
  displayName: string;
  country: string;
  currency: string;
  utcOffsetHours: number;
}

/**
 * schema.org Event from a backend record. Returns null without required fields.
 * `canonicalPath` is the address the page declares as canonical, so the two
 * can never point at different pages.
 */
export function buildEventSchema(event: any, city: SchemaCity, canonicalPath: string): Record<string, unknown> | null {
  const name = event?.event_name || event?.venue_name;
  const date = typeof event?.event_date === 'string' ? event.event_date.slice(0, 10) : '';
  if (!name || !/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;

  const offset = offsetString(city.utcOffsetHours);
  const startTime = parseStartTime(event.event_time);
  // Date-only startDate is valid schema.org when the time is unparseable.
  const startDate = startTime ? `${date}T${startTime}:00${offset}` : date;
  const url = `${BASE}${canonicalPath}`;

  const schema: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'Event',
    name,
    startDate,
    // A listing the venue marked as called off ("BAZAR – Cancelled").
    eventStatus: /\b(cancelled|canceled|called off)\b/i.test(name)
      ? 'https://schema.org/EventCancelled'
      : 'https://schema.org/EventScheduled',
    eventAttendanceMode: 'https://schema.org/OfflineEventAttendanceMode',
    url,
  };

  // An end time earlier than the start ("10 PM - 3 AM") is the next morning.
  const endTime = startTime ? parseEndTime(event.event_time) : null;
  if (startTime && endTime) {
    const endDate = endTime > startTime ? date : nextDay(date);
    schema.endDate = `${endDate}T${endTime}:00${offset}`;
  }

  const description = eventDescription(event);
  if (description) schema.description = description;

  if (event.venue_name || event.venue_lat) {
    schema.location = {
      '@type': 'Place',
      name: event.venue_name || name,
      address: {
        '@type': 'PostalAddress',
        streetAddress: event.venue_address || undefined,
        addressLocality: city.displayName,
        // The neighbourhood ("Bandra West"), which the street address often leaves out.
        addressRegion: typeof event.venue_area === 'string' && event.venue_area.trim() ? event.venue_area.trim() : undefined,
        addressCountry: countryCode(city.country),
      },
      ...(event.venue_lat && event.venue_lng
        ? { geo: { '@type': 'GeoCoordinates', latitude: event.venue_lat, longitude: event.venue_lng } }
        : {}),
    };
  }

  const media = Array.isArray(event.media_urls) ? event.media_urls[0] : event.media_url_1;
  if (typeof media === 'string' && /\.(jpe?g|png|webp)$/i.test(media)) {
    schema.image = [media];
  }

  const price = parsePrice(event.ticket_price);
  if (price) {
    const link = offerUrl(event);
    schema.offers = {
      '@type': price.from ? 'AggregateOffer' : 'Offer',
      ...(price.from ? { lowPrice: price.amount } : { price: price.amount }),
      priceCurrency: price.currency ?? city.currency,
      availability: 'https://schema.org/InStock',
      url: link ?? url,
    };
  }

  // Only when the venue said entry is free, with no condition attached.
  if (typeof event.ticket_price === 'string' && /^\s*free(\s+entry)?\s*$/i.test(event.ticket_price)) {
    schema.isAccessibleForFree = true;
  }

  if (event.artist && typeof event.artist === 'string') {
    const names = event.artist.split(/[,|]/).map((a: string) => a.trim()).filter(Boolean);
    if (names.length) schema.performer = names.map((n: string) => ({ '@type': 'PerformingGroup', name: n }));
  }

  // The listings name no promoter, so the venue is the organizer: it is the
  // one posting the night, and the page shows it as the host.
  const organizer = venueOrganizer(event);
  if (organizer) schema.organizer = organizer;

  return schema;
}

/** The venue as schema.org Organization, with its website or Instagram when the record has one. */
function venueOrganizer(event: any): Record<string, unknown> | null {
  const name = event?.venue_name_original || event?.venue_name;
  if (!name || typeof name !== 'string') return null;
  const site = typeof event.venue_website === 'string' && /^https?:\/\//i.test(event.venue_website.trim())
    ? event.venue_website.trim()
    : null;
  const ig = typeof event.venue_final_instagram === 'string' ? event.venue_final_instagram.trim() : '';
  const igUrl = ig
    ? (/^https?:\/\//i.test(ig) ? ig : `https://www.instagram.com/${ig.replace(/^@/, '')}`)
    : null;
  const url = site ?? igUrl;
  return { '@type': 'Organization', name: name.trim(), ...(url ? { url } : {}) };
}

/** schema.org ItemList of event page links (for vibe/area listing pages). */
export function buildItemListSchema(
  events: any[],
  city: string,
  listName: string,
): Record<string, unknown> | null {
  const items = events
    .filter((e) => (e?.event_id ?? e?.id) != null && (e?.event_name || e?.venue_name))
    .slice(0, 10);
  if (items.length === 0) return null;

  return {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: listName,
    numberOfItems: items.length,
    itemListElement: items.map((e, i) => ({
      '@type': 'ListItem',
      position: i + 1,
      name: e.event_name || e.venue_name,
      url: `${BASE}${eventPath(city, e)}`,
    })),
  };
}

/** Organization + WebSite for the landing page. */
export function buildOrganizationSchema(): Record<string, unknown> {
  return {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': 'Organization',
        '@id': `${BASE}/#org`,
        name: "Where's My Vibe",
        url: BASE,
        logo: `${BASE}/logo.png`,
        description:
          "Where's My Vibe is a free website that maps what is on tonight in Dubai, Bangalore, Mumbai and Delhi by reading what venues post publicly each day.",
        founder: { '@type': 'Person', name: 'Arpit Jhamb' },
        // Public profiles that describe the site, so search engines tie them to it.
        sameAs: [
          'https://www.instagram.com/wheres.my.vibe/',
          'https://e27.co/startups/where-s-my-vibe/',
          'https://www.f6s.com/wheres-my-vibe',
          'https://www.indiehackers.com/product/wheres-my-vibe',
          'https://www.sideprojectors.com/project/114297',
          'https://launchpadindia.co/listing/wheres-my-vibe',
        ],
      },
      {
        '@type': 'WebSite',
        '@id': `${BASE}/#website`,
        name: "Where's My Vibe",
        url: BASE,
        publisher: { '@id': `${BASE}/#org` },
      },
    ],
  };
}
