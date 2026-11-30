'use client';

import { useState, useMemo, useRef, useLayoutEffect, useEffect, Suspense } from 'react';
import { useParams, useSearchParams } from 'next/navigation';
import { useClientSideVenues } from '@/hooks/useClientSideVenues';
import { useScrollRestore, pageViewKey } from '@/hooks/useScrollRestore';
import { type HierarchicalFilterState } from '@/types';
import TopNav from '@/components/navigation/TopNav';
import LoadError from '@/components/shared/LoadError';
import { useViewState } from '@/hooks/useViewState';
import NavPill from '@/components/navigation/NavPill';
import CategoryPills from '@/components/filters/CategoryPills';
import StackedEventCards from '@/components/events/StackedEventCards';
import FilterBottomSheet from '@/components/filters/FilterBottomSheet';
import { useFilterOptions } from '@/hooks/useFilterOptions';
import {
  getCategoryColorForStackedCards,
  transformVenueDataToStackedCards
} from '@/lib/stacked-card-adapter';
import { getCityConfig } from '@/config/cities.config';
import { useTheme } from '@/contexts/ThemeContext';
import { getCityDateString } from '@/lib/city-date';
import { getVibeDataById } from '@/config/vibes-data';
import { FRAME_MAX_WIDTH } from '@/lib/theme/tokens';
import { parseTimeString } from '@/lib/time-utils';
import { X } from 'lucide-react';

function CardsInner() {
  const params = useParams();
  const { isDarkMode } = useTheme();
  const city = (params?.city as string) || 'dubai';
  const cityConfig = getCityConfig(city);
  const searchParams = useSearchParams();

  // Kept across Back and Forward, so the list comes back on the same date and filters.
  const [filters, setFilters] = useViewState<HierarchicalFilterState>('filters', () => {
    // Deep-link seeds (initializer-only — the URL seeds state, it is not
    // two-way-bound): ?cat=Club+Night (repeatable), ?area=Indiranagar,
    // ?date=today|tomorrow|YYYY-MM-DD|all, ?vibe=brunch, ?q=search text.
    // (date=all: no date filter — every upcoming event; the home's vibe tiles.)
    // Same contract as the map page (MapPageClient).
    const catParams = searchParams?.getAll('cat') ?? [];
    const vibeParam = searchParams?.get('vibe');
    const areaParam = searchParams?.get('area');
    const dateParam = searchParams?.get('date');
    const qParam = searchParams?.get('q');

    const seededCategories = [...catParams];
    if (vibeParam) {
      const vibe = getVibeDataById(vibeParam);
      if (vibe) seededCategories.push(...vibe.categories);
    }

    // "Today" is the CITY's today, not the viewer's — building the entry via
    // UTC midnight matches how event dates parse for comparison in any
    // viewer timezone. (Viewer-local `new Date()` made an IST viewer's list
    // show zero Dubai events between IST- and Dubai-midnight.)
    const cityTodayEntry = (offsetDays = 0) => {
      const d = new Date(`${getCityDateString(city)}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + offsetDays);
      return d.toDateString();
    };
    let seededDates = [cityTodayEntry(0)];
    if (dateParam === 'all') {
      seededDates = [];
    } else if (dateParam === 'tomorrow') {
      seededDates = [cityTodayEntry(1)];
    } else if (dateParam && dateParam !== 'today') {
      const d = new Date(dateParam);
      if (!Number.isNaN(d.getTime())) seededDates = [d.toDateString()];
    }

    return {
      selectedPrimaries: { genres: [], vibes: [] },
      selectedSecondaries: { genres: {}, vibes: {} },
      expandedPrimaries: { genres: [], vibes: [] },
      eventCategories: {
        selectedPrimaries: Array.from(new Set(seededCategories)),
        selectedSecondaries: {},
        expandedPrimaries: [],
      },
      attributes: { venue: [], energy: [], timing: [], status: [] },
      selectedAreas: [areaParam || cityConfig.defaultAreaLabel],
      activeDates: seededDates,
      activeOffers: [],
      searchQuery: qParam ?? '',
    };
  });

  const { allVenues, filteredVenues, isLoading, error } = useClientSideVenues(filters);

  // The category chips count what each category WOULD show: every filter
  // applied (date, search, area…) except the category choice itself. Counting
  // from the date alone left the numbers unchanged after a search.
  const chipFilters = useMemo<HierarchicalFilterState>(() => ({
    ...filters,
    eventCategories: { selectedPrimaries: [], selectedSecondaries: {}, expandedPrimaries: [] },
  }), [filters]);
  const { filteredVenues: chipVenues } = useClientSideVenues(chipFilters);

  // Keep the address in step with the view, so a refresh or a shared link
  // opens the same date, categories and search. replaceState, not a router
  // push: nothing re-renders and Back still leaves the list.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const query = new URLSearchParams();
    const today = new Date(`${getCityDateString(city)}T00:00:00Z`).toDateString();
    const dates = filters.activeDates;
    if (dates.length === 0) query.set('date', 'all');
    else if (dates.length === 1 && dates[0] !== today) {
      const d = new Date(dates[0]);
      if (!Number.isNaN(d.getTime())) {
        query.set('date', `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`);
      }
    }
    for (const cat of filters.eventCategories?.selectedPrimaries ?? []) query.append('cat', cat);
    const area = filters.selectedAreas?.[0];
    if (area && area !== cityConfig.defaultAreaLabel) query.set('area', area);
    const search = filters.searchQuery?.trim();
    if (search) query.set('q', search);
    const next = `${window.location.pathname}${query.toString() ? `?${query}` : ''}`;
    if (next !== `${window.location.pathname}${window.location.search}`) {
      // Pin the name this page's scroll and open card are saved under, so
      // coming Back from an event still finds them after the address changed.
      window.history.replaceState({ ...(window.history.state ?? {}), __wmvViewKey: pageViewKey() }, '', next);
    }
  }, [filters, city, cityConfig.defaultAreaLabel]);

  // ?search=1 (the home page's search icon) opens the same search and filter
  // sheet the search icon on this page and on the map opens.
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(() => searchParams?.get('search') === '1');
  const [navHeight, setNavHeight] = useState(140);
  const [pillsHeight, setPillsHeight] = useState(0);
  const pillsRef = useRef<HTMLDivElement>(null);
  const cardsScrollRef = useRef<HTMLDivElement>(null);
  // Back from an event lands on the same card.
  useScrollRestore(cardsScrollRef, !isLoading);

  // Re-runs when loading ends: the page returns a loader first, so on the
  // first pass the pills don't exist yet. With [] deps the height stayed 0,
  // the scroll area started under the fixed pills, and an expanded card
  // scrolled its title underneath them.
  useLayoutEffect(() => {
    const el = pillsRef.current;
    if (!el) return;
    const update = () => setPillsHeight(el.offsetHeight);
    update();
    if (typeof ResizeObserver !== 'undefined') {
      const obs = new ResizeObserver(update);
      obs.observe(el);
      return () => obs.disconnect();
    }
  }, [isLoading]);

  const { filterOptions } = useFilterOptions();

  const handleFiltersChange = (newFilters: HierarchicalFilterState) => {
    setFilters(newFilters);
  };

  const handleDateChange = (dates: string[]) => {
    setFilters(prev => ({ ...prev, activeDates: dates }));
  };

  const dateFilteredVenues = useMemo(() => {
    if (filters.activeDates.length === 0) return allVenues;
    return allVenues.filter(venue => {
      if (!venue.event_date) return false;
      try {
        const venueDate = new Date(venue.event_date).toDateString();
        return filters.activeDates.includes(venueDate);
      } catch { return false; }
    });
  }, [allVenues, filters.activeDates]);

  const cards = useMemo(() => {
    const allCards = transformVenueDataToStackedCards(filteredVenues, city);
    const eventMap = new Map<string, typeof allCards[0]>();
    allCards.forEach(card => {
      if (card.event.id && !eventMap.has(card.event.id)) {
        eventMap.set(card.event.id, card);
      }
    });
    // Soonest first: by date, then start time, then venue. The data arrives
    // sorted by venue name, which put a 25 Dec event above today's.
    const startMinutes = (time?: string) => {
      const minutes = time ? parseTimeString(time) : -1;
      return minutes < 0 ? 24 * 60 : minutes;
    };
    return Array.from(eventMap.values()).sort((a, b) =>
      (a.event.event_date || '').localeCompare(b.event.event_date || '')
      || startMinutes(a.event.event_time_start) - startMinutes(b.event.event_time_start)
      || (a.venue.venue_name || '').localeCompare(b.venue.venue_name || ''));
  }, [filteredVenues]);

  const searchText = filters.searchQuery?.trim() ?? '';
  const selectedCategories = filters.eventCategories?.selectedPrimaries ?? [];
  const clearSearch = () => setFilters(prev => ({ ...prev, searchQuery: '' }));
  const clearCategories = () => setFilters(prev => ({
    ...prev,
    eventCategories: { selectedPrimaries: [], selectedSecondaries: {}, expandedPrimaries: [] },
  }));
  const showAllDates = () => setFilters(prev => ({ ...prev, activeDates: [] }));

  // Clip the overlapping-card stack to the last card's real bottom. The deck's
  // negative margins otherwise reserve ~680px of phantom height below the last
  // card (a negative-margin + scroll-height browser quirk), which shows as an
  // over-scroll gap on mobile. Re-runs on expand/collapse and when the filtered
  // card set changes. (Same fix as /[city]/vibe/[vibeId].)
  useEffect(() => {
    const root = cardsScrollRef.current;
    if (!root) return;
    const stack = root.querySelector('.stacked-cards-stack') as HTMLElement | null;
    if (!stack) return;

    let adjusting = false;
    let raf = 0;
    const fix = () => {
      if (adjusting) return;
      adjusting = true;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        stack.style.height = 'auto';
        const cardEls = stack.querySelectorAll<HTMLElement>('.stacked-card');
        if (cardEls.length) {
          const last = cardEls[cardEls.length - 1];
          stack.style.height = `${Math.ceil(last.offsetTop + last.offsetHeight)}px`;
        }
        requestAnimationFrame(() => { adjusting = false; });
      });
    };

    fix();
    const mo = new MutationObserver(fix);
    mo.observe(stack, { subtree: true, attributes: true, attributeFilter: ['class', 'style'], childList: true });
    const ro = new ResizeObserver(fix);
    ro.observe(stack);
    window.addEventListener('resize', fix);
    return () => {
      mo.disconnect();
      ro.disconnect();
      window.removeEventListener('resize', fix);
      cancelAnimationFrame(raf);
    };
  }, [cards]);

  if (isLoading) {
    return (
      <main className="h-screen w-full flex items-center justify-center" style={{ background: 'var(--wmv-bg)' }}>
        <div className="p-8 max-w-md text-center">
          <h3 className="text-lg font-semibold mb-2 text-white">Loading Venues...</h3>
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-500 mx-auto mt-4"></div>
        </div>
      </main>
    );
  }

  if (error && allVenues.length === 0) return <LoadError full />;

  return (
    <>
      <style>{`#cards-scroll-container::-webkit-scrollbar { display: none; }`}</style>
      <div className="wmv-phone-frame" style={{
        maxWidth: FRAME_MAX_WIDTH,
        margin: '0 auto',
        height: '100dvh',
        overflow: 'hidden',
        transform: 'translateZ(0)',
        background: 'var(--wmv-bg)',
      }}>
      <main className="h-full w-full" style={{ background: 'var(--wmv-bg)' }}>
        <h1 className="sr-only">Events in {cityConfig.displayName}</h1>
        <TopNav
          embedded={false}
          hideProfile={true}
          onSearchClick={() => setIsFilterSheetOpen(true)}
          showDatePicker={true}
          datePickerProps={{
            venues: dateFilteredVenues,
            selectedDates: filters.activeDates,
            onDateChange: handleDateChange,
          }}
          onHeightChange={setNavHeight}
          darkMode={isDarkMode}
        />

        <div
          ref={pillsRef}
          className="fixed left-0 right-0 z-30 px-2"
          style={{ top: navHeight + 6 }}
        >
          <CategoryPills
            filters={filters}
            onFiltersChange={handleFiltersChange}
            venues={chipVenues}
            inlineMode={true}
            variant="outlined"
            wrapPills={true}
            darkMode={isDarkMode}
          />
          {searchText && (
            <div className="flex items-center gap-2 pt-1.5">
              <button
                type="button"
                onClick={clearSearch}
                aria-label={`Clear search for ${searchText}`}
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[12px] font-semibold"
                style={{ background: 'var(--wmv-raised)', color: 'var(--wmv-ink)', border: '1px solid var(--wmv-line-strong)', maxWidth: '100%' }}
              >
                <span className="truncate">Search: &ldquo;{searchText}&rdquo;</span>
                <X className="w-3.5 h-3.5 flex-shrink-0" aria-hidden />
              </button>
              <span className="text-[11px]" style={{ color: 'var(--wmv-ink-faint)' }}>
                {cards.length} {cards.length === 1 ? 'result' : 'results'}
              </span>
            </div>
          )}
        </div>

        <div
          id="cards-scroll-container"
          ref={cardsScrollRef}
          className="fixed left-2 right-2 bottom-0 z-10 overflow-y-auto rounded-2xl"
          style={{
            background: 'var(--wmv-bg)',
            top: `${navHeight + 6 + pillsHeight + 6}px`,
            // Held back until the pills have been measured: before that the
            // list started ~10px too high and slid under the pills, which
            // read as the first card overlapping them. Later height changes
            // (a filter wrapping the pills to another row) still animate.
            visibility: pillsHeight > 0 ? 'visible' : 'hidden',
            transition: pillsHeight > 0 ? 'top 0.22s ease-out' : 'none',
            scrollBehavior: 'smooth',
            WebkitOverflowScrolling: 'touch',
            scrollbarWidth: 'none' as const,
            msOverflowStyle: 'none' as any,
          }}
        >
          {cards.length === 0 ? (
            <div className="flex flex-col items-center text-center px-6 pt-16" role="status">
              <p className="text-[17px] font-semibold" style={{ color: 'var(--wmv-ink)' }}>
                {searchText ? `Nothing matches “${searchText}”` : 'Nothing listed for this choice'}
              </p>
              <p className="text-[13px] mt-2 max-w-[280px]" style={{ color: 'var(--wmv-ink-muted)' }}>
                {filters.activeDates.length > 0
                  ? 'Try another day, or look across all dates.'
                  : 'Try a different search or fewer filters.'}
              </p>
              <div className="flex flex-wrap justify-center gap-2 mt-5">
                {searchText && (
                  <button type="button" onClick={clearSearch} className="wmv-invert rounded-full px-4 h-10 text-[12px] font-bold uppercase tracking-wider">Clear search</button>
                )}
                {selectedCategories.length > 0 && (
                  <button type="button" onClick={clearCategories} className="rounded-full px-4 h-10 text-[12px] font-bold uppercase tracking-wider" style={{ border: '1px solid var(--wmv-line-strong)', color: 'var(--wmv-ink)' }}>Clear categories</button>
                )}
                {filters.activeDates.length > 0 && (
                  <button type="button" onClick={showAllDates} className="rounded-full px-4 h-10 text-[12px] font-bold uppercase tracking-wider" style={{ border: '1px solid var(--wmv-line-strong)', color: 'var(--wmv-ink)' }}>All dates</button>
                )}
              </div>
            </div>
          ) : (
            <StackedEventCards
              cards={cards}
              getCategoryColor={getCategoryColorForStackedCards}
              highlightCategories={selectedCategories}
            />
          )}
        </div>

        <FilterBottomSheet
          isOpen={isFilterSheetOpen}
          onClose={() => setIsFilterSheetOpen(false)}
          filters={filters}
          onFiltersChange={handleFiltersChange}
          filterOptions={filterOptions}
        />
        <NavPill city={city} active="cards" hidden={isFilterSheetOpen} />
      </main>
      </div>
    </>
  );
}

// useSearchParams requires a Suspense boundary for `next build` (CSR bailout).
export default function CityCardsPage() {
  return (
    <Suspense fallback={null}>
      <CardsInner />
    </Suspense>
  );
}
