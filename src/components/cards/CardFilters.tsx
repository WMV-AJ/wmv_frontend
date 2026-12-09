'use client';

// Category chips and a day strip for list pages built on StackedCardsListPage
// (area, venue, all events, tomorrow, this week, seasonal). Both reuse the live
// list page's pieces: CategoryPills as on /[city]/cards, and the day pills
// styled as in TopNav. Filtering is client-side over the cards already loaded.
import { useMemo, useState, type ReactNode } from 'react';
import CategoryPills from '@/components/filters/CategoryPills';
import type { HierarchicalFilterState, Venue } from '@/types';
import type { EventCardData } from '@/components/events/StackedEventCards';
import { getCityDateString } from '@/lib/city-date';

const EMPTY_FILTERS: HierarchicalFilterState = {
  selectedPrimaries: { genres: [], vibes: [] },
  selectedSecondaries: { genres: {}, vibes: {} },
  expandedPrimaries: { genres: [], vibes: [] },
  eventCategories: { selectedPrimaries: [], selectedSecondaries: {}, expandedPrimaries: [] },
  attributes: { venue: [], energy: [], timing: [], status: [] },
  selectedAreas: [],
  activeDates: [],
  activeOffers: [],
  searchQuery: '',
};

const DAY_NAMES = ['SUN', 'MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT'];

type Category = { primary?: string; secondary?: string };

function categoriesOf(card: EventCardData): Category[] {
  const list = (card.event as { event_categories?: Category[] }).event_categories;
  return Array.isArray(list) ? list : [];
}

function matchesCategories(card: EventCardData, filters: HierarchicalFilterState): boolean {
  const state = filters.eventCategories;
  if (!state || state.selectedPrimaries.length === 0) return true;
  return categoriesOf(card).some((cat) => {
    if (!cat.primary || !state.selectedPrimaries.includes(cat.primary)) return false;
    const secondaries = state.selectedSecondaries[cat.primary] ?? [];
    return secondaries.length === 0 || (!!cat.secondary && secondaries.includes(cat.secondary));
  });
}

interface DayStripProps {
  dates: string[];
  selected: string | null;
  today: string;
  onSelect: (date: string | null) => void;
}

/** Day pills in the live TopNav style: weekday over day number, TODAY tag, weekends in red. */
function DayStrip({ dates, selected, today, onSelect }: DayStripProps): ReactNode {
  return (
    <div className="flex items-center gap-2 overflow-x-auto scrollbar-hide px-3 pt-3 pb-1" style={{ scrollbarWidth: 'none' }}>
      <button
        type="button"
        onClick={() => onSelect(null)}
        className="flex flex-col items-center justify-center px-3 rounded-xl whitespace-nowrap flex-shrink-0"
        style={{ minHeight: 44, border: selected === null ? '1px solid rgba(202, 138, 4, 0.5)' : '1px solid var(--wmv-line)', background: selected === null ? 'rgba(202, 138, 4, 0.3)' : 'transparent' }}
        aria-pressed={selected === null}
      >
        <span className={`text-[10px] font-semibold uppercase tracking-wider ${selected === null ? 'text-amber-300' : 'text-gray-500'}`}>All</span>
        <span className={`text-[13px] font-bold ${selected === null ? 'text-white' : 'text-gray-400'}`}>Dates</span>
      </button>
      {dates.map((date) => {
        const day = new Date(`${date}T12:00:00Z`).getUTCDay();
        const isSelected = selected === date;
        const isToday = date === today;
        const isWeekend = day === 0 || day === 6;
        return (
          <button
            key={date}
            type="button"
            onClick={() => onSelect(isSelected ? null : date)}
            aria-pressed={isSelected}
            className={`flex flex-col items-center justify-center px-3 rounded-xl whitespace-nowrap flex-shrink-0 relative ${isSelected ? 'bg-amber-600/30' : ''}`}
            style={{
              minHeight: 44,
              ...(isSelected ? { border: '1px solid rgba(202, 138, 4, 0.5)' } : isToday ? { border: '1px solid rgba(202, 138, 4, 0.4)' } : { border: '1px solid transparent' }),
            }}
          >
            {isToday && (
              <span className="absolute -top-2 left-1/2 -translate-x-1/2 text-[7px] font-bold px-1.5 py-0.5 rounded bg-amber-600 text-white tracking-wider">TODAY</span>
            )}
            <span className={`text-[10px] font-semibold uppercase tracking-wider ${isSelected ? 'text-amber-300' : isWeekend ? 'text-red-400' : 'text-gray-500'}`}>
              {DAY_NAMES[day]}
            </span>
            <span className={`text-[13px] font-bold ${isSelected ? 'text-white' : isToday ? 'text-amber-400' : 'text-gray-400'}`}>
              {Number(date.slice(8, 10))}
            </span>
          </button>
        );
      })}
    </div>
  );
}

interface Options {
  city: string;
  /** Show the day strip when the cards span more than one day. */
  withDates?: boolean;
  /** Start on the first day instead of all days (long lists, like the live list page). */
  startOnFirstDay?: boolean;
}

/** Category chips (and optionally a day strip) plus the cards they leave visible. */
export function useCardFilters(cards: EventCardData[], { city, withDates = false, startOnFirstDay = false }: Options): { toolbar: ReactNode; filtered: EventCardData[] } {
  const [filters, setFilters] = useState<HierarchicalFilterState>(EMPTY_FILTERS);
  const [picked, setDay] = useState<string | null | undefined>(undefined);

  const dates = useMemo(
    () => [...new Set(cards.map((card) => card.event.event_date?.slice(0, 10)).filter((d): d is string => !!d))].sort(),
    [cards],
  );
  // Until someone taps a day: the first day on long lists, otherwise every day.
  const day = picked !== undefined ? picked : (withDates && startOnFirstDay ? dates[0] ?? null : null);
  const onDay = useMemo(
    () => (day ? cards.filter((card) => card.event.event_date?.slice(0, 10) === day) : cards),
    [cards, day],
  );
  const filtered = useMemo(() => onDay.filter((card) => matchesCategories(card, filters)), [onDay, filters]);

  // CategoryPills counts by each record's event_categories.
  const chipRecords = useMemo(
    () => onDay.map((card) => ({ event_categories: categoriesOf(card) })) as unknown as Venue[],
    [onDay],
  );

  const showDates = withDates && dates.length > 1;
  const toolbar = cards.length === 0 ? null : (
    <div style={{ borderBottom: '1px solid var(--wmv-line)' }}>
      {showDates && <DayStrip dates={dates} selected={day} today={getCityDateString(city)} onSelect={setDay} />}
      <div className="px-2 pt-2 pb-2">
        <CategoryPills
          filters={filters}
          onFiltersChange={setFilters}
          venues={chipRecords}
          inlineMode={true}
          variant="outlined"
          wrapPills={true}
          darkMode={true}
        />
      </div>
    </div>
  );

  return { toolbar, filtered };
}
