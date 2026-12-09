'use client';

import { useMemo, type ReactNode } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { MapPin } from 'lucide-react';
import { useClientSideVenues } from '@/hooks/useClientSideVenues';
import { type HierarchicalFilterState } from '@/types';
import { transformVenueDataToStackedCards } from '@/lib/stacked-card-adapter';
import { getCityConfig } from '@/config/cities.config';
import { trackEvent } from '@/lib/analytics/track';
import { isUpcomingInCity } from '@/lib/city-date';
import { findAreaBySlug, findTown, humanizeSlug, isInTown } from '@/lib/areas';
import StackedCardsListPage, { ListPageHeader } from '@/components/cards/StackedCardsListPage';
import { displayFont, bodyFont } from '@/lib/theme/tokens';
import { SeoIntro } from '@/components/seo/ServerEventList';
import { sortCardsByDate } from '@/lib/stacked-card-adapter';
import { useCardFilters } from '@/components/cards/CardFilters';

// No filters — we want ALL venues from context, then filter by area ourselves so
// the count matches the homepage "Areas" row exactly.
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


interface ServerContentProps {
  heading?: string;
  /** The answer sentence with {count} where the number goes. */
  answerWithCount?: string;
  answerEmpty?: string;
  /** The server's count, shown until the cards have loaded. */
  serverCount?: number;
  cityName?: string;
  /** Server-rendered plain list, shown until the cards load. */
  serverList?: ReactNode;
}

export default function AreaListingPage({ heading, answerWithCount, answerEmpty, serverCount = 0, cityName, serverList }: ServerContentProps) {
  const router = useRouter();
  const params = useParams();
  const city = (params?.city as string) || 'dubai';
  const areaSlug = (params?.areaSlug as string) || '';

  const { allVenues, isLoading } = useClientSideVenues(EMPTY_FILTERS);

  // Resolve the real area label from the slug (areas are dynamic data strings).
  // A town page (Noida, Gurgaon) matches on the street address instead.
  const town = useMemo(() => findTown(city, areaSlug), [city, areaSlug]);
  const areaName = useMemo(
    () => town?.name ?? findAreaBySlug(allVenues as Array<{ area?: string | null }>, areaSlug),
    [allVenues, areaSlug, town],
  );

  // All upcoming events in this area → deduped stacked cards.
  const cards = useMemo(() => {
    if (!areaName) return [];
    const matched = allVenues.filter((v: any) => {
      // City-anchored upcoming check (see isUpcomingInCity).
      if (!isUpcomingInCity(v.event_date, city)) return false;
      return town ? isInTown(town, v.address) : v.area === areaName;
    });

    const allCards = transformVenueDataToStackedCards(matched as any, city);
    const eventMap = new Map<string, typeof allCards[0]>();
    allCards.forEach(card => {
      if (card.event.id && !eventMap.has(card.event.id)) {
        eventMap.set(card.event.id, card);
      }
    });
    return sortCardsByDate(Array.from(eventMap.values()));
  }, [allVenues, areaName, town, city]);

  const { toolbar, filtered } = useCardFilters(cards, { city });
  const shownCount = isLoading ? serverCount : cards.length;
  // The page's text sits below the events, so the top is just the area, its count and the chips.
  const outro = heading ? (
    <div style={{ paddingBottom: 96 }}>
      <SeoIntro
        heading={heading}
        answer={shownCount > 0 ? (answerWithCount ?? '').replace('{count}', String(shownCount)) : (answerEmpty ?? '')}
      />
    </div>
  ) : undefined;

  const title = areaName ?? humanizeSlug(areaSlug);

  const header = (
    <ListPageHeader
      onViewMap={areaName && !town ? () => { trackEvent('nav_view_change', { from: 'area_list', to: 'map', source: 'list_header', area: areaName }); router.push(`/${city}/map?area=${encodeURIComponent(areaName)}`); } : undefined}
      onBack={() => router.push(`/${city}`)}
      icon={<MapPin style={{ width: 12, height: 12, color: '#0a0a14' }} />}
      iconBg="#f4c430"
      title={title}
      subtitle={
        isLoading ? 'Loading…'
        : filtered.length === cards.length
          ? `${cards.length} event${cards.length === 1 ? '' : 's'} · ${cityName ?? getCityConfig(city).displayName}`
          : `${filtered.length} of ${cards.length} events · ${cityName ?? getCityConfig(city).displayName}`
      }
    />
  );

  const emptyState = (
    <div style={{ padding: '64px 24px', textAlign: 'center' }}>
      <div style={{ fontFamily: displayFont, fontSize: 18, color: 'var(--wmv-ink)' }}>
        No events in {title} right now
      </div>
      <div style={{ fontFamily: bodyFont, fontSize: 11, color: 'var(--wmv-ink-muted)', marginTop: 8, lineHeight: 1.5 }}>
        Check back soon — the city updates daily.
      </div>
    </div>
  );

  return (
    <StackedCardsListPage
      city={city}
      header={header}
      cards={filtered}
      toolbar={toolbar}
      isLoading={isLoading}
      emptyState={emptyState}
      mastheadFrom="area"
      outro={outro}
      serverList={serverList}
    />
  );
}
