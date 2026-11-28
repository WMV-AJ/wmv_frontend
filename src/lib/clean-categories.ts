// The classifier sometimes has nothing to say about an event's subcategory and
// writes a filler word instead of leaving it empty. Cards print the subcategory
// as a label, so "UNKNOWN" ended up on screen (14 Delhi events on 2026-11-28).
// An empty subcategory is already handled everywhere: the label is left out.

const FILLER_SUBCATEGORIES = new Set(['unknown', 'none', 'n/a', 'na', 'null', 'other', 'unspecified']);

interface RawCategory {
  primary?: unknown;
  secondary?: unknown;
  [key: string]: unknown;
}

/** Blank out filler subcategories; anything that is not a category list passes through untouched. */
export function cleanEventCategories<T>(categories: T): T {
  if (!Array.isArray(categories)) return categories;
  return categories.map((category: RawCategory) => {
    if (!category || typeof category !== 'object') return category;
    const secondary = typeof category.secondary === 'string' ? category.secondary.trim() : '';
    if (!FILLER_SUBCATEGORIES.has(secondary.toLowerCase())) return category;
    return { ...category, secondary: '' };
  }) as T;
}
