'use client';

import React from 'react';
import { useParams } from 'next/navigation';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Utensils, Laugh, Moon, Music2, Trophy, Sun, Clock, Waves, Sparkles, Coffee,
  // 046/047 city-specific category icons
  Martini, Beer, Wrench, Users, PartyPopper, Mic, Wine, Zap, Briefcase, Film,
  Tag, // generic fallback for unknown categories
} from 'lucide-react';
import { HierarchicalFilterState, EventCategoryFilterState, Venue } from '@/types';
import {
  getCategoryColor,
  getHexColor,
  getDisplayName, SHORT_DISPLAY_NAMES } from '@/lib/category-mappings';
import { getCityConfig } from '@/config/cities.config';

interface CategoryPillsProps {
  filters: HierarchicalFilterState;
  onFiltersChange: (filters: HierarchicalFilterState) => void;
  venues: Venue[];
  inlineMode?: boolean;
  variant?: 'filled' | 'outlined';
  wrapPills?: boolean;
  /** Max rows when wrapPills is on; pills are dealt across rows evenly and the
   *  rows scroll horizontally together. Default 3. */
  wrapRows?: number;
  darkMode?: boolean;
}


// Icon mapping for primary categories — keys match DB event_categories[].primary exactly
const CATEGORY_ICONS: Record<string, React.ComponentType<{ className?: string }>> = {
  'Food & Dining': Utensils,
  'Sports Viewing': Trophy,
  'Live Performance': Music2,
  'Club Night': Moon,
  'Day Party & Afterwork': Sun,
  'Happy Hour': Clock,
  'Pool Party': Waves,
  'Ladies Night': Sparkles,
  'Brunch': Coffee,
  'Comedy Night': Laugh,
  // 046/047 city-specific additions
  'Cocktail Bar Night': Martini,
  'Pub Night': Beer,
  'Workshop': Wrench,
  'Family & Kids': Users,
  'Activities': PartyPopper,
  'Karaoke': Mic,
  'Tasting Event': Wine,
  'Pop Up': Zap,
  'Business Event': Briefcase,
  'Bollywood Night': Film,
  'Standup Comedy': Mic,
};

const CategoryPills: React.FC<CategoryPillsProps> = ({
  filters,
  onFiltersChange,
  venues,
  inlineMode = false,
  variant = 'filled',
  wrapPills = false,
  wrapRows = 3,
  darkMode = false,
}) => {
  const isOutlined = variant === 'outlined';
  const eventCategories: EventCategoryFilterState = filters.eventCategories || {
    selectedPrimaries: [],
    selectedSecondaries: {},
    expandedPrimaries: []
  };

  const getCategoryCount = (primaryCategory: string): number => {
    return venues.filter(venue => {
      const categories = venue.event_categories || [];
      return categories.some(cat => cat.primary === primaryCategory);
    }).length;
  };

  const handlePrimaryClick = (category: string) => {
    const currentPrimaries = eventCategories.selectedPrimaries;
    const currentExpanded = eventCategories.expandedPrimaries;

    if (currentPrimaries.includes(category)) {
      onFiltersChange({
        ...filters,
        eventCategories: {
          ...eventCategories,
          selectedPrimaries: currentPrimaries.filter(c => c !== category),
          expandedPrimaries: currentExpanded.filter(c => c !== category),
          selectedSecondaries: Object.fromEntries(
            Object.entries(eventCategories.selectedSecondaries).filter(([key]) => key !== category)
          )
        }
      });
    } else {
      onFiltersChange({
        ...filters,
        eventCategories: {
          ...eventCategories,
          selectedPrimaries: [...currentPrimaries, category],
          expandedPrimaries: [...currentExpanded, category]
        }
      });
    }
  };

  const handleSecondaryClick = (primary: string, secondary: string) => {
    const currentSecondaries = eventCategories.selectedSecondaries[primary] || [];
    const isCurrentlySelected = currentSecondaries.includes(secondary);
    const newSecondaries = isCurrentlySelected
      ? currentSecondaries.filter(s => s !== secondary)
      : [...currentSecondaries, secondary];

    if (newSecondaries.length === 0 && isCurrentlySelected) {
      onFiltersChange({
        ...filters,
        eventCategories: {
          ...eventCategories,
          selectedSecondaries: Object.fromEntries(
            Object.entries(eventCategories.selectedSecondaries).filter(([key]) => key !== primary)
          )
        }
      });
      return;
    }

    const primaryIsSelected = eventCategories.selectedPrimaries.includes(primary);
    const primaryIsExpanded = eventCategories.expandedPrimaries.includes(primary);

    onFiltersChange({
      ...filters,
      eventCategories: {
        selectedPrimaries: primaryIsSelected
          ? eventCategories.selectedPrimaries
          : [...eventCategories.selectedPrimaries, primary],
        expandedPrimaries: primaryIsExpanded
          ? eventCategories.expandedPrimaries
          : [...eventCategories.expandedPrimaries, primary],
        selectedSecondaries: {
          ...eventCategories.selectedSecondaries,
          [primary]: newSecondaries
        }
      }
    });
  };

  const getExpandedSecondaries = () => {
    const secondaries: Array<{ primary: string, secondary: string }> = [];
    eventCategories.expandedPrimaries.forEach(primary => {
      // Build secondary counts from live venue data — sorted by count, top 5 only
      const countMap = new Map<string, number>();
      venues.forEach(venue => {
        (venue.event_categories || []).forEach(cat => {
          if (cat.primary === primary && cat.secondary) {
            countMap.set(cat.secondary, (countMap.get(cat.secondary) || 0) + 1);
          }
        });
      });
      Array.from(countMap.entries())
        .sort((a, b) => b[1] - a[1])
        .slice(0, 5)
        .forEach(([secondary]) => secondaries.push({ primary, secondary }));
    });
    return secondaries;
  };

  const expandedSecondaries = getExpandedSecondaries();

  // City-driven pill list (migration 046/047 — backend city_config.event_categories,
  // mirrored into frontend CityUiConfig.eventCategories and synced via
  // /api/cities at runtime). Falls back to any organically-observed categories
  // in the venues data if the city's taxonomy is empty (e.g. a freshly-onboarded
  // city before its taxonomy is curated).
  const params = useParams();
  const citySlug = (Array.isArray(params?.city) ? params.city[0] : params?.city) || '';
  const cityCfg = getCityConfig(citySlug);

  const taxonomy: string[] = cityCfg.eventCategories?.length
    ? cityCfg.eventCategories
    : Array.from(new Set(
        venues.flatMap(v => (v.event_categories || []).map(c => c.primary).filter(Boolean) as string[])
      ));

  // The city's own order, not busiest-first: sorting by count moved every
  // chip to a new place each time the date or search changed. A selected
  // category stays even at zero, so it can always be switched off again.
  const sortedCategories = taxonomy
    .map(category => ({ category, count: getCategoryCount(category) }))
    .filter(({ category, count }) => count > 0 || eventCategories.selectedPrimaries.includes(category));

  const renderPill = (category: string) => {
    const isSelected = eventCategories.selectedPrimaries.includes(category);
    const isExpanded = eventCategories.expandedPrimaries.includes(category);
    const hexColor = getHexColor(getCategoryColor(category));
    const displayName = getDisplayName(category);
    const label = isOutlined ? (SHORT_DISPLAY_NAMES[category] || displayName) : displayName;
    const count = getCategoryCount(category);
    const IconComponent = CATEGORY_ICONS[category] ?? Tag;

    return (
      <button
        key={`category-${category}`}
        onClick={() => handlePrimaryClick(category)}
        className={`flex items-center gap-[3px] px-2 py-[3px] rounded-full text-[11px] font-semibold uppercase whitespace-nowrap flex-shrink-0 transition-all duration-200 ${ isSelected ? 'shadow-md' : 'hover:shadow-sm'
        }`}
        style={isOutlined ? {
          // Unselected: category hue as text, darkened on light so pale hues read.
          color: isSelected ? '#ffffff' : `color-mix(in srgb, ${hexColor}, #000 var(--wmv-accent-darken, 0%))`,
          background: isSelected ? hexColor : darkMode ? 'rgba(8,8,18,0.92)' : 'rgba(255,255,255,0.9)',
          border: `1.5px solid ${hexColor}`,
        } : {
          color: '#ffffff',
          background: isSelected ? hexColor : `${hexColor}CC`,
          border: `1px solid ${isSelected ? hexColor : hexColor + '90'}`,
        }}
      >
        {IconComponent && <IconComponent className="w-3 h-3" />}
        {/* "FOOD | 64", not "FOOD (64)". The bracket read as an aside; the rule
            reads as two fields of one label. The separator is dimmed so the
            count stays subordinate to the category name.

            Label, rule and count share ONE span on purpose. As direct children
            of the button they were flex items, so the button's gap landed on
            both sides of the rule on top of its own margin — four gaps' worth
            of air around a single glyph. Inside a plain span the gap no longer
            applies and the rule's own padding is the only spacing there is. */}
        <span>
          {label}
          <span className="opacity-45 font-normal px-[2px]">|</span>
          {count}
        </span>
        {isExpanded && ' ↓'}
      </button>
    );
  };

  // Wrapped layout: at most `wrapRows` rows (3 by default), filled evenly so
  // no row is much longer than the others, all scrolling horizontally as one
  // block. Fewer than ~4 pills per row would look sparse, so the row count
  // grows with the list: ≤4 pills → 1 row, ≤8 → 2, otherwise the max.
  const maxRows = Math.max(1, Math.floor(wrapRows));
  const rowCount = Math.min(maxRows, Math.max(1, Math.ceil(sortedCategories.length / 4)));
  const perRow = Math.ceil(sortedCategories.length / rowCount);
  const rows: string[][] = Array.from({ length: rowCount }, (_, i) =>
    sortedCategories.slice(i * perRow, (i + 1) * perRow).map(({ category }) => category),
  ).filter(r => r.length > 0);

  const pillsContent = (
    <div className="flex flex-col gap-2">
      {/* Primary Category Row with Icons */}
      {/* The right edge fades out, so a chip cut off there reads as "more this
          way" rather than a clipped label. */}
      <div
        className="overflow-x-auto scrollbar-hide pb-0.5"
        style={{
          scrollbarWidth: 'none', msOverflowStyle: 'none',
          WebkitMaskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)',
          maskImage: 'linear-gradient(to right, #000 calc(100% - 28px), transparent)',
        }}
      >
        {wrapPills ? (
          <div className="flex flex-col gap-1 w-max min-w-full">
            {rows.map((row, i) => (
              <div key={`pill-row-${i}`} className="flex gap-1">{row.map(renderPill)}</div>
            ))}
          </div>
        ) : (
          <div className="flex gap-1">
            {sortedCategories.map(({ category }) => renderPill(category))}
          </div>
        )}
      </div>

      {/* Secondary Category Row - Animated */}
      <AnimatePresence>
        {expandedSecondaries.length > 0 && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{
              opacity: 0,
              height: 0,
              transition: {
                opacity: { duration: 0.1 },
                height: { duration: 0.22, delay: 0.08, ease: 'easeInOut' },
              },
            }}
            transition={{
              height: { duration: 0.22, ease: 'easeOut' },
              opacity: { duration: 0.15, delay: 0.15 },
            }}
            className="overflow-hidden"
          >
            <div className="flex gap-1.5 overflow-x-auto scrollbar-hide pb-0.5 pt-0.5" style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
              {expandedSecondaries.map(({ primary, secondary }) => {
                const isSelected = eventCategories.selectedSecondaries[primary]?.includes(secondary) || false;
                const hexColor = getHexColor(getCategoryColor(primary));
                return (
                  <button
                    key={`category-${primary}-${secondary}`}
                    onClick={() => handleSecondaryClick(primary, secondary)}
                    className={`px-2 py-0.5 rounded-full text-[10px] font-semibold whitespace-nowrap flex-shrink-0 transition-all duration-200 ${ isSelected ? 'shadow-lg scale-105' : ''
                    }`}
                    style={isOutlined ? {
                      // Unselected: category hue as text, darkened on light so pale hues read.
          color: isSelected ? '#ffffff' : `color-mix(in srgb, ${hexColor}, #000 var(--wmv-accent-darken, 0%))`,
                      background: isSelected ? hexColor : darkMode ? 'rgba(8,8,18,0.92)' : 'rgba(255,255,255,0.9)',
                      border: `1.5px solid ${hexColor}`,
                    } : {
                      color: '#ffffff',
                      background: isSelected ? hexColor : `${hexColor}99`,
                      border: `1px solid ${isSelected ? hexColor : hexColor + '60'}`,
                    }}
                  >
                    {secondary}
                  </button>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );

  if (inlineMode) {
    return pillsContent;
  }

  return (
    <>
      <div className="fixed top-0 left-0 right-0 h-[130px] bg-gradient-to-b from-black/40 via-black/20 to-transparent pointer-events-none z-39" />
      <div className="fixed top-[110px] left-0 right-0 z-30 px-2 pt-1 pb-1">
        {pillsContent}
      </div>
    </>
  );
};

export default CategoryPills;
