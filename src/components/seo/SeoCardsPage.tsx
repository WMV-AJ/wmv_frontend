'use client';

// Live list-page cards for the search-facing list pages (all events, tomorrow,
// this week, next weekend, Christmas, New Year's Eve). The server picks the
// events and renders them as a plain list, which stays in the HTML for
// crawlers until the cards load; the cards, chips and day strip are the live
// list page's own components.
import { useMemo, type ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { Building2, CalendarDays } from 'lucide-react';
import { useClientSideVenues } from '@/hooks/useClientSideVenues';
import type { HierarchicalFilterState } from '@/types';
import { sortCardsByDate, transformVenueDataToStackedCards } from '@/lib/stacked-card-adapter';
import StackedCardsListPage, { ListPageHeader } from '@/components/cards/StackedCardsListPage';
import { useCardFilters } from '@/components/cards/CardFilters';
import { trackEvent } from '@/lib/analytics/track';

const ALL_VENUES: HierarchicalFilterState = {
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

interface Props {
  city: string;
  cityName: string;
  /** Header title, e.g. "Christmas". */
  title: string;
  /** Event ids the server chose for this page; the cards show exactly these. */
  eventIds: string[];
  /** Day strip on pages that span several days. */
  withDates: boolean;
  /** Server-rendered plain list, shown until the cards load. */
  serverList: ReactNode;
  /** Server-rendered heading, answer, links and questions, shown after the cards. */
  outro: ReactNode;
  /** Back target and analytics label. */
  from: string;
  /** Open on the first day (the all-events list runs for months). */
  startOnFirstDay?: boolean;
  /** Server-rendered block above the cards (the venue page's details and offers). */
  intro?: ReactNode;
  /** Header badge: a calendar for date pages, a building for a venue. */
  badge?: 'calendar' | 'venue';
  /** Where Back goes; the city home by default. */
  backHref?: string;
}

export default function SeoCardsPage({ city, cityName, title, eventIds, withDates, serverList, outro, from, startOnFirstDay = false, intro, badge = 'calendar', backHref }: Props): ReactNode {
  const router = useRouter();
  const { allVenues, isLoading } = useClientSideVenues(ALL_VENUES);
  const wanted = useMemo(() => new Set(eventIds), [eventIds]);

  const cards = useMemo(() => {
    const rows = (allVenues as Array<{ event_id?: unknown }>).filter((row) => row.event_id != null && wanted.has(String(row.event_id)));
    const seen = new Set<string>();
    const unique = transformVenueDataToStackedCards(rows as never, city).filter((card) => {
      const id = String(card.event.id);
      if (seen.has(id)) return false;
      seen.add(id);
      return true;
    });
    return sortCardsByDate(unique);
  }, [allVenues, wanted, city]);

  const { toolbar, filtered } = useCardFilters(cards, { city, withDates, startOnFirstDay });
  const total = isLoading ? eventIds.length : cards.length;
  const subtitle = isLoading
    ? `${total} event${total === 1 ? '' : 's'} · ${cityName}`
    : filtered.length === cards.length
      ? `${total} event${total === 1 ? '' : 's'} · ${cityName}`
      : `${filtered.length} of ${total} events · ${cityName}`;

  const header = (
    <ListPageHeader
      onBack={() => router.push(backHref ?? `/${city}`)}
      onViewMap={() => { trackEvent('nav_view_change', { from, to: 'map', source: 'list_header' }); router.push(`/${city}/map`); }}
      icon={badge === 'venue'
        ? <Building2 style={{ width: 12, height: 12, color: '#0a0a14' }} />
        : <CalendarDays style={{ width: 12, height: 12, color: '#0a0a14' }} />}
      iconBg="#f4c430"
      title={title}
      subtitle={subtitle}
    />
  );

  return (
    <StackedCardsListPage
      city={city}
      header={header}
      toolbar={toolbar}
      cards={filtered}
      isLoading={isLoading}
      mastheadFrom={from}
      serverList={serverList}
      intro={intro}
      outro={outro}
    />
  );
}
