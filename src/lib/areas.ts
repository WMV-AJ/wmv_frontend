// Helpers for the per-area listing page (/[city]/area/[areaSlug]).
// Areas aren't a static config like vibes — they're just `venue.area` strings
// derived from the data — so we slugify for clean URLs and reverse-look-up the
// real area name from the loaded venues.

export function slugifyArea(area: string): string {
  return area
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

/** Find the original area label whose slug matches `slug`, from loaded venues. */
export function findAreaBySlug(
  venues: Array<{ area?: string | null }>,
  slug: string,
): string | undefined {
  for (const v of venues) {
    if (v.area && slugifyArea(v.area) === slug) return v.area;
  }
  return undefined;
}

/** Title-case a slug for display before venue data has loaded. */
export function humanizeSlug(slug: string): string {
  return slug
    .split('-')
    .filter(Boolean)
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}


/**
 * The name to show for an area.
 *
 * Area values come straight from Google and from ticketing sites, so the same
 * place arrives as "Nakhlat Jumeira", "Nakhlat Jumeira - Jumeirah" and "Palm
 * Jumeirah", and the filter listed "Trade Centre - Trade Centre 1" beside
 * "Trade Center First - Trade Centre 1". Applied where events enter the front
 * end, so counts, filters, links and labels all use the one name.
 */
const AREA_ALIASES: ReadonlyArray<[RegExp, string]> = [
  [/^nakhlat jumeira\b/i, 'Palm Jumeirah'],
  [/jumeirah beach residence|\bjbr\b/i, 'JBR'],
  [/^marsa dubai$/i, 'Dubai Marina'],
];

function aliasFor(text: string): string | undefined {
  return AREA_ALIASES.find(([pattern]) => pattern.test(text))?.[1];
}

export function displayArea(raw: string | null | undefined): string {
  const text = (raw ?? '').replace(/\s+/g, ' ').trim();
  if (!text) return '';
  const whole = aliasFor(text);
  if (whole) return whole;
  // "District - Neighbourhood" and "Street, Block, Neighbourhood": the last
  // part is the name people use. Skip filler parts such as "...".
  const parts = text.split(/\s+-\s+|,/).map((part) => part.trim()).filter((part) => /[a-z0-9]/i.test(part));
  const last = parts[parts.length - 1] ?? text;
  return (aliasFor(last) ?? last)
    .replace(/\bJumeira\b/g, 'Jumeirah')
    .replace(/\bTrade Center\b/gi, 'Trade Centre');
}

/**
 * Delhi NCR towns from the backend's venue_town field (absent or null on rows
 * it has not classified, and everywhere before the backfill). "Delhi" itself
 * is never appended: it is the city.
 */
const NCR_TOWNS = ['Noida', 'Gurugram', 'Ghaziabad', 'Faridabad', 'Delhi'] as const;
export type NcrTown = (typeof NCR_TOWNS)[number];

/** The row's town when the backend set a known one, else null. */
export function townOf(row: { venue_town?: unknown } | null | undefined): NcrTown | null {
  const value = typeof row?.venue_town === 'string' ? row.venue_town.trim() : '';
  return (NCR_TOWNS as readonly string[]).includes(value) ? (value as NcrTown) : null;
}

/**
 * The area name to show: displayArea, plus ", {town}" when the row has a town
 * other than Delhi that the name does not already contain. "Sector 43" is in
 * both Noida and Gurugram; "Sector 43, Gurugram" is one place. Without a town
 * this is exactly displayArea, so nothing changes before the backfill.
 */
export function areaLabel(rawArea: string | null | undefined, town: NcrTown | null): string {
  const area = displayArea(rawArea);
  if (!town || town === 'Delhi') return area;
  if (!area) return town;
  const aliases = town === 'Gurugram' ? /\b(gurugram|gurgaon)\b/i : new RegExp(`\\b${town}\\b`, 'i');
  return aliases.test(area) ? area : `${area}, ${town}`;
}

/** The label for an event row (raw backend record). */
export function rowAreaLabel(row: { venue_area?: unknown; venue_town?: unknown } | null | undefined): string {
  return areaLabel(typeof row?.venue_area === 'string' ? row.venue_area : null, townOf(row));
}

/** A town that has its own area page (/delhi/area/noida); "Delhi" is the city page. */
export function townForSlug(slug: string): NcrTown | null {
  if (slug === 'gurgaon') return 'Gurugram';
  const town = NCR_TOWNS.find((t) => t !== 'Delhi' && slugifyArea(t) === slug);
  return town ?? null;
}
