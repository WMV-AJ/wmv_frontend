// ── VIBE DATA (icon-free) ─────────────────────────────────────────────
// The vibe list + matching logic WITHOUT the lucide-react icon imports, so
// server-side code (generateMetadata, sitemap.ts, JSON-LD builders) can use
// vibes without pulling an icon library into the server bundle.
//
// UI code should keep importing from '@/config/vibes', which re-exports
// everything here and layers the Icon component on top.

export interface VibeData {
  id: string;
  label: string;
  color: string;
  keywords: string[];
  categories: string[];
  /** 'category' (default when categories exist): the event must carry one of
   *  `categories`. 'either': a keyword in the vibe/venue text also counts, for
   *  vibes that have no category of their own (rooftops, beach clubs). */
  match?: 'category' | 'either';
  /** Plural noun used in SEO titles, e.g. "Brunches in Dubai". */
  seoNoun: string;
  /** One-line feeling, shown on the home page's vibe fan. */
  description: string;
  /** Local photo (public/home3) for the fan when no live event image exists. */
  fallbackImage: string;
}

export const VIBES_DATA: VibeData[] = [
  { id: 'clubs',   label: 'Clubs',        color: '#f4c430', keywords: ['nightclub', 'club', 'dance'], categories: ['Club Night'],                       seoNoun: 'Club nights',
    description: 'A floor to disappear into. One more song before you leave.', fallbackImage: '/home3/club-entry.webp' },
  { id: 'brunch',  label: 'Brunch',       color: '#34d399', keywords: ['brunch'],                     categories: ['Brunch'],                           seoNoun: 'Brunches',
    description: 'A long table, good company, and nowhere else to be.', fallbackImage: '/home3/brunch.webp' },
  { id: 'rooftops',label: 'Rooftops',     color: '#f472b6', keywords: ['rooftop', 'terrace'],         categories: [], match: 'either',                                  seoNoun: 'Rooftop nights',
    description: 'Go a little higher. See the evening differently.', fallbackImage: '/home3/rooftop.webp' },
  { id: 'ladies',  label: 'Ladies Night', color: '#ec4899', keywords: ['ladies night', 'ladies'],     categories: ['Ladies Night'],                     seoNoun: 'Ladies nights',
    description: 'The right room. The right people. Your kind of night.', fallbackImage: '/home3/friends-night.webp' },
  { id: 'beach',   label: 'Beach Clubs',  color: '#22d3ee', keywords: ['beach', 'pool'],              categories: ['Pool Party'], match: 'either',                      seoNoun: 'Beach club days',
    description: 'Sea air, warm lights, and plans that stretch past sunset.', fallbackImage: '/home3/beach-terrace.webp' },
  { id: 'happy',   label: 'Happy Hour',   color: '#f59e0b', keywords: ['happy hour'],                 categories: ['Happy Hour'],                       seoNoun: 'Happy hours',
    description: 'A good drink, an easy conversation, another round.', fallbackImage: '/home3/cocktails.webp' },
  { id: 'pool',    label: 'Pool Party',   color: '#06b6d4', keywords: ['pool party'],                 categories: ['Pool Party', 'Day Party & Afterwork'], seoNoun: 'Pool parties',
    description: 'Open skies and weekend energy, whenever you need it.', fallbackImage: '/home3/pool-terrace.webp' },
  { id: 'live',    label: 'Live Music',   color: '#84cc16', keywords: ['live music', 'live'],         categories: ['Live Performance'],                 seoNoun: 'Live music nights',
    description: 'For the nights you remember because you heard them live.', fallbackImage: '/home3/live-performance.webp' },
];

export function getVibeDataById(id: string | null | undefined): VibeData | undefined {
  if (!id) return undefined;
  return VIBES_DATA.find(v => v.id === id);
}

/**
 * The vibe page that lists exactly these categories, if there is one. The home
 * tiles use it so that "Clubs" on a tile and "Clubs" in the footer open the
 * same page; a tile with no matching vibe page opens the filtered list.
 */
export function getVibeForCategories(categories: readonly string[]): VibeData | undefined {
  const wanted = new Set(categories);
  return VIBES_DATA.find((vibe) =>
    vibe.match !== 'either'
    && vibe.categories.length === wanted.size
    && vibe.categories.every((category) => wanted.has(category)));
}

// Does a venue/event record match a vibe? Mirrors the original inline logic
// from the homepage: keyword match against event_vibe + venue category +
// venue_highlights, OR an event_categories primary match.
/* eslint-disable @typescript-eslint/no-explicit-any */
export function matchesVibe(venue: any, vibe: Pick<VibeData, 'keywords' | 'categories' | 'match'>): boolean {
  const vibeArr: string[] = Array.isArray(venue.event_vibe) ? venue.event_vibe : [];
  const catArr: string[] = Array.isArray(venue.venue_category)
    ? venue.venue_category
    : typeof venue.category === 'string' ? [venue.category] : [];

  const highlightsText = (() => {
    try {
      const raw = venue.venue_highlights;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed.flatMap((o: any) => Object.keys(o)).join(' ') : '';
    } catch { return ''; }
  })();

  const haystack = [...vibeArr, ...catArr, highlightsText].join(' ').toLowerCase();
  // Whole words only, so "club" no longer matches inside "clubhouse".
  const keywordMatch = vibe.keywords.some(kw => new RegExp(`(^|[^a-z])${kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}([^a-z]|$)`).test(haystack));

  const evCats = (() => {
    try {
      const raw = venue.event_categories;
      const parsed = typeof raw === 'string' ? JSON.parse(raw) : raw;
      return Array.isArray(parsed) ? parsed.map((c: any) => c?.primary || '').filter(Boolean) : [];
    } catch { return []; }
  })();
  const categoryMatch = vibe.categories.length > 0 && evCats.some((p: string) => vibe.categories.includes(p));

  // A vibe with its own category is that category: the Clubs page listed
  // brunches held at venues whose description mentions "club", and its two
  // counts disagreed. Keywords decide only for vibes without a category.
  const byCategoryOnly = vibe.categories.length > 0 && vibe.match !== 'either';
  return byCategoryOnly ? categoryMatch : (keywordMatch || categoryMatch);
}
