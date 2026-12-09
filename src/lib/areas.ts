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
 * Towns inside a city's listing that people search for by their own name:
 * "comedy shows noida", not "comedy shows delhi". A town page lives at the
 * area address (/delhi/area/noida) and takes every event whose street address
 * names the town, because the area field holds only "Sector 43", which exists
 * in both Gurgaon and Noida.
 */
export interface Town {
  slug: string;
  name: string;
  pattern: RegExp;
}

const TOWNS: Readonly<Record<string, ReadonlyArray<Town>>> = {
  delhi: [
    { slug: 'gurgaon', name: 'Gurgaon', pattern: /\b(gurugram|gurgaon)\b/i },
    { slug: 'noida', name: 'Noida', pattern: /\bnoida\b/i },
  ],
};

export function townsFor(city: string): ReadonlyArray<Town> {
  return TOWNS[city.toLowerCase()] ?? [];
}

export function findTown(city: string, slug: string): Town | undefined {
  return townsFor(city).find((town) => town.slug === slug);
}

export function isInTown(town: Town, address: string | null | undefined): boolean {
  return typeof address === 'string' && town.pattern.test(address);
}
