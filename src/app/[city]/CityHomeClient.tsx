'use client';

import { useState, useEffect, useMemo, useRef } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { useVenueData } from '@/contexts/VenueDataContext';
import { useCitiesVersion } from '@/contexts/CitiesProvider';
import { onSavedEventsChange, readSavedEvents, toggleSavedEvent } from '@/lib/saved-events';
import { VIBES_DATA, getVibeForCategories, matchesVibe } from '@/config/vibes-data';
import { ALL_CITIES, getCityConfig, type CitySlug } from '@/config/cities.config';
import { getCityDateString } from '@/lib/city-date';
import { ArrowUpRight } from 'lucide-react';
import { trackEvent } from '@/lib/analytics/track';
import { useScrollRestore } from '@/hooks/useScrollRestore';
import HomeMasthead from '@/components/navigation/HomeMasthead';
import LoadError from '@/components/shared/LoadError';
import NavPill from '@/components/navigation/NavPill';
import { T } from '@/lib/theme/tokens';
import { HP, homePaletteVars } from '@/components/home/home-palette';
import { H4_LABEL, TILE_RULE, getCardAccent, accentFromHex } from '@/components/shared/card-style';
import { HF } from '@/components/home/home-fonts';
import { getShortDisplayName } from '@/lib/category-mappings';
import { getCategoryTagline, getCategoryFallbackImage, getVibeTileGroup } from '@/config/category-copy';
import { isHomeCityHidden } from '@/config/home-cities';
import HomeVibeTiles, { type VibeTile } from '@/components/home/HomeVibeTiles';
import HomeMapOrList from '@/components/home/HomeMapOrList';
import VibeFan, { type VibeFanItem } from '@/components/home/VibeFan';
import type { HowStats } from '@/components/home/HowItWorks';
import { HomeFooter } from '@/components/home/HomeClosing';
import {
  HomeSectionHeader,
  CountUp,
  HScrollRail,
  EventTile,
  NumberedRow,
  RailEndTile,
} from '@/components/home/HomeParts';

// Type, colour and components follow the map tile / list page system
// (@/components/shared/card-style, @/components/home/*). Fonts: Inter /
// Inter Tight via `font-inter` / `font-tight` (globals.css @font-face),
// preloaded in ./page.tsx.

// ── HELPERS ───────────────────────────────────────────────────────────

function getCityHour(city: CitySlug | string): number {
  const offsetHours = getCityConfig(city).utcOffsetHours;
  const now = new Date();
  const cityMinutes = (now.getUTCHours() * 60 + now.getUTCMinutes() + offsetHours * 60) % (24 * 60);
  return cityMinutes / 60;
}

function parseTimeHours(s: string): number | null {
  const m = s.match(/(\d{1,2}):(\d{2})\s*(AM|PM)/i);
  if (!m) return null;
  let h = parseInt(m[1]);
  const min = parseInt(m[2]);
  const p = m[3].toUpperCase();
  if (p === 'PM' && h !== 12) h += 12;
  if (p === 'AM' && h === 12) h = 0;
  return h + min / 60;
}

function isVideoUrl(url?: string, type?: string): boolean {
  return type === 'video' || /\.(mp4|mov|webm)(\?.*)?$/i.test(url || '');
}
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function photoOf(r: any): string | null {
  return (r.media_url_1 && !isVideoUrl(r.media_url_1, r.media_type_1)) ? r.media_url_1
    : (r.media_url_2 && !isVideoUrl(r.media_url_2, r.media_type_2)) ? r.media_url_2 : null;
}

// Primary categories on a row, de-duplicated, in stored order.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function primariesOf(r: any): string[] {
  return Array.from(new Set(
    (Array.isArray(r.event_categories) ? r.event_categories : []).map((c: { primary?: string }) => c?.primary).filter(Boolean),
  ));
}

// True once a today event's end time has passed on the city clock. Events
// without a parsable end ("late", "sunrise", no end) or that run past
// midnight are never "over" today.
function hasEnded(eventTime: string | null | undefined, cityHour: number): boolean {
  if (!eventTime) return false;
  const parts = eventTime.split('-').map(p => p.trim());
  const startH = parseTimeHours(parts[0] || '');
  const endH = parseTimeHours(parts[1] || '');
  if (startH === null || endH === null || endH < startH) return false;
  return cityHour >= endH;
}

function utcDateKey(eventDate: string): string | null {
  const d = new Date(eventDate);
  if (isNaN(d.getTime())) return null;
  return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
}

// ── COMPONENT ─────────────────────────────────────────────────────────
/** Event rails show this many tiles, then the map / list tile. */
const RAIL_LIMIT = 8;

interface CityHomeProps {
  /** Server-rendered summary of today's events, placed above the footer. */
  serverSummary?: React.ReactNode;
}

export default function CityHome({ serverSummary }: CityHomeProps) {
  const router = useRouter();
  const params = useParams();
  const city = (params?.city as string) || 'dubai';

  useCitiesVersion(); // re-render once the runtime city list arrives
  const [liked, setLiked] = useState<Set<string>>(new Set());
  // The page scrolls inside <main>; section observers use it as their root.
  const mainRef = useRef<HTMLElement | null>(null);

  // Venue data comes from the shared VenueDataProvider (root layout) — this
  // page used to fire its own /api/venues fetch concurrently with the
  // provider's, doubling upstream load on every home visit (the thundering
  // herd behind the intermittent 503s).
  const { allVenues, isLoadingVenues, venueError } = useVenueData();
  const loading = isLoadingVenues;
  // Back from an event, the map or the list lands on the same spot.
  useScrollRestore(mainRef, !loading);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const venues = useMemo<any[]>(() => {
    // "Upcoming" is anchored to the CITY's calendar day, not the viewer's:
    // a viewer in IST at 00:30 looking at Dubai (UTC+4, still yesterday
    // evening there) must NOT have Dubai's tonight filtered out as "past".
    // Event dates are compared as UTC date-parts (they parse as UTC midnight).
    const cityToday = getCityDateString(city); // YYYY-MM-DD in the city's tz
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (allVenues as any[]).filter((v) => {
      if (!v.event_date) return true;
      const ds = utcDateKey(v.event_date);
      return !ds || ds >= cityToday;
    });
  }, [allVenues, city]);

  // Vibes with at least one upcoming event here, for the footer links.
  const liveVibeIds = useMemo(
    () => VIBES_DATA.filter((vibe) => venues.some((v) => matchesVibe(v, vibe))).map((vibe) => vibe.id),
    [venues],
  );

  // Saved events live in the browser, shared with Save on the event page, so
  // a heart tapped here is still filled after a refresh and on the event page.
  useEffect(() => {
    const sync = () => setLiked(readSavedEvents());
    sync();
    return onSavedEventsChange(sync);
  }, []);
  const toggle = (id: string) => { toggleSavedEvent(id); };

  useEffect(() => {
    // Landing page + marketing sections follow the visitor's last city.
    try { window.localStorage.setItem('wmv_last_city', city); } catch { /* ignore */ }
  }, [city]);

  const todayStr = getCityDateString(city);
  const dubaiHour = getCityHour(city);

  const todayVenues = venues.filter(v => {
    if (!v.event_date) return false;
    return utcDateKey(v.event_date) === todayStr;
  });

  // All of today (city date), one row per event — the same set the list's
  // ?date=today shows, so "See all N" lands on N cards. Still-on / upcoming
  // first, then by start time; finished ones sink to the end.
  const todayEvents = (() => {
    const seen = new Set<string>();
    const startOf = (e: { event_time?: string }) =>
      parseTimeHours((e.event_time || '').split('-')[0]?.trim() || '') ?? 99;
    return todayVenues
      .filter(v => {
        const k = String(v.event_id ?? `${v.venue_id}-${v.event_time}`);
        if (seen.has(k)) return false;
        seen.add(k);
        return true;
      })
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      .sort((a: any, b: any) => {
        const ea = hasEnded(a.event_time, dubaiHour) ? 1 : 0;
        const eb = hasEnded(b.event_time, dubaiHour) ? 1 : 0;
        if (ea !== eb) return ea - eb;
        const sa = startOf(a), sb = startOf(b);
        if (sa !== sb) return sa - sb;
        const ra = a.rating ?? 0, rb = b.rating ?? 0;
        if (ra !== rb) return rb - ra;
        return (a.venue_id ?? 0) - (b.venue_id ?? 0);
      });
  })();

  // THIS weekend only (Fri/Sat/Sun of the current week, city-anchored).
  // Once the weekend is underway, only the remaining days show — e.g. on a
  // Saturday you get Saturday + Sunday, never next week's Friday.
  const weekendByDay = (() => {
    const dayNames = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
    const monthNames = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const anchor = new Date(`${todayStr}T00:00:00Z`);
    const dow = anchor.getUTCDay();
    // Offset from today to THIS weekend's Friday (negative once the weekend
    // has started: Sat → -1, Sun → -2).
    const fridayOffset = dow === 6 ? -1 : dow === 0 ? -2 : 5 - dow;
    return [0, 1, 2]
      .map(i => {
        const d = new Date(anchor);
        d.setUTCDate(d.getUTCDate() + fridayOffset + i);
        const ds = `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}-${String(d.getUTCDate()).padStart(2, '0')}`;
        return { ds, label: `${dayNames[d.getUTCDay()]} · ${d.getUTCDate()} ${monthNames[d.getUTCMonth()]}` };
      })
      .filter(({ ds }) => ds >= todayStr) // drop weekend days already past
      .map(({ ds, label }) => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const map = new Map<string, any>();
        venues.forEach(v => {
          if (!v.event_date || utcDateKey(v.event_date) !== ds) return;
          const key = `${v.venue_id}-${ds}`;
          if (!map.has(key)) map.set(key, v);
        });
        // Timed events first, in start order; "All Day" style values next; no time last.
        const rank = (e: { event_time?: string }): number => {
          if (!e.event_time) return 200;
          return parseTimeHours(e.event_time.split('-')[0]?.trim() || '') ?? 100;
        };
        const events = Array.from(map.values()).sort((a, b) => rank(a) - rank(b) || (a.venue_id ?? 0) - (b.venue_id ?? 0));
        return { ds, label, events };
      });
  })();

  // The three numbers under the headline: today, tomorrow, this weekend.
  const countOn = (dates: string[]): number => {
    const ids = new Set<string>();
    venues.forEach((v) => {
      const ds = v.event_date ? utcDateKey(v.event_date) : null;
      if (ds && dates.includes(ds)) ids.add(String(v.event_id ?? `${v.venue_id}-${ds}-${v.event_time}`));
    });
    return ids.size;
  };
  const tomorrowStr = (() => {
    const d = new Date(`${todayStr}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    return d.toISOString().slice(0, 10);
  })();
  const weekendDates = weekendByDay.map((d) => d.ds);

  const areaMap = new Map<string, number>();
  venues.forEach(v => {
    if (v.area) areaMap.set(v.area, (areaMap.get(v.area) || 0) + 1);
  });
  const areas = Array.from(areaMap.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6)
    .map(([label, count]) => ({ label, count }));

  // ── Today's vibes (fan) ─────────────────────────────────────────────
  // Built from the categories actually on today (city date). Counted the way
  // the list filters — an event counts for every category it carries, once
  // per event — so "See N" lands on N cards. Photos only (video frames would
  // trigger /api/video-thumb). No events today → the next day that has some.
  const fan = useMemo(() => {
    // Same category set + order as the list/map's CategoryPills for that day:
    // the city's taxonomy (or, if empty, what the rows carry), rows with any
    // matching primary counted, zero-count dropped, sorted by that count.
    const cityCats = getCityConfig(city).eventCategories ?? [];
    const rowsOn = (ds: string) => venues.filter((r) => r.event_date && utcDateKey(r.event_date) === ds);
    const build = (ds: string, dateParam: string): VibeFanItem[] => {
      const rows = rowsOn(ds);
      const byCat = new Map<string, { ids: Set<string>; rowCount: number; firstRows: any[]; anyRows: any[] }>(); // eslint-disable-line @typescript-eslint/no-explicit-any
      rows.forEach((r) => {
        primariesOf(r).forEach((prim, i) => {
          const b = byCat.get(prim) ?? { ids: new Set<string>(), rowCount: 0, firstRows: [], anyRows: [] };
          b.ids.add(String(r.event_id ?? `${r.venue_id}-${r.event_time}`));
          b.rowCount += 1;
          (i === 0 ? b.firstRows : b.anyRows).push(r);
          byCat.set(prim, b);
        });
      });
      const taxonomy = cityCats.length ? cityCats : Array.from(byCat.keys());
      return taxonomy
        .filter((prim) => (byCat.get(prim)?.rowCount ?? 0) > 0)
        .map((prim) => [prim, byCat.get(prim)!] as const)
        .sort((a, b) => b[1].rowCount - a[1].rowCount)
        .map(([prim, b]) => {
          // One photo per card (first-category rows first), and the day's top
          // sub-categories for this one.
          const photo = [...b.firstRows, ...b.anyRows].map((r) => photoOf(r)).find(Boolean) ?? null;
          const subs = new Map<string, number>();
          [...b.firstRows, ...b.anyRows].forEach((r) => {
            (Array.isArray(r.event_categories) ? r.event_categories : []).forEach((c: { primary?: string; secondary?: string }) => {
              if (c?.primary === prim && c.secondary && c.secondary !== prim) subs.set(c.secondary, (subs.get(c.secondary) ?? 0) + 1);
            });
          });
          return {
            id: prim,
            label: getShortDisplayName(prim),
            description: getCategoryTagline(prim),
            count: b.ids.size,
            accent: getCardAccent(prim),
            media: photo ? { src: photo } : null,
            subcategories: Array.from(subs.entries()).sort((x, y) => y[1] - x[1]).slice(0, 4).map(([s]) => s),
            fallbackImage: getCategoryFallbackImage(prim),
            href: `/${city}/cards?date=${dateParam}&cat=${encodeURIComponent(prim)}`,
          };
        });
    };
    const today = build(todayStr, 'today');
    if (today.length) return { title: "Today's vibes", ds: todayStr, items: today, rows: rowsOn(todayStr) };
    const next = venues
      .map((r) => (r.event_date ? utcDateKey(r.event_date) : null))
      .filter((d): d is string => !!d && d > todayStr)
      .sort()[0];
    if (!next) return { title: "Today's vibes", ds: todayStr, items: [] as VibeFanItem[], rows: [] as any[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const tomorrow = (() => { const d = new Date(`${todayStr}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1); return d.toISOString().slice(0, 10); })();
    const dayName = new Date(`${next}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'long', timeZone: 'UTC' });
    return { title: next === tomorrow ? "Tomorrow's vibes" : `${dayName}'s vibes`, ds: next, items: build(next, next), rows: rowsOn(next) };
  }, [venues, todayStr, city]);

  // Pick your vibe: every upcoming event (today on), grouped into tiles by
  // category (getVibeTileGroup), counted the list's way — any category, one
  // per event. Six at most, 10+ events each.
  const vibeTiles = useMemo<VibeTile[]>(() => {
    type Acc = { label: string; cats: Set<string>; ids: Set<string>; firstRows: any[]; anyRows: any[] }; // eslint-disable-line @typescript-eslint/no-explicit-any
    const groups = new Map<string, Acc>();
    venues.forEach((r) => {
      const seenGroups = new Set<string>();
      primariesOf(r).forEach((prim, i) => {
        const g = getVibeTileGroup(prim);
        const id = g?.id ?? prim;
        const acc = groups.get(id) ?? { label: g?.label ?? getShortDisplayName(prim), cats: new Set<string>(), ids: new Set<string>(), firstRows: [], anyRows: [] };
        (g?.categories ?? [prim]).forEach((c) => acc.cats.add(c));
        acc.ids.add(String(r.event_id ?? `${r.venue_id}-${r.event_date}-${r.event_time}`));
        if (!seenGroups.has(id)) (i === 0 ? acc.firstRows : acc.anyRows).push(r);
        seenGroups.add(id);
        groups.set(id, acc);
      });
    });
    return Array.from(groups.entries())
      .filter(([, a]) => a.ids.size >= 10)
      .sort((a, b) => b[1].ids.size - a[1].ids.size)
      .slice(0, 6)
      .map(([id, a]) => {
        const cats = Array.from(a.cats);
        const photoRow = [...a.firstRows, ...a.anyRows].find((r) => photoOf(r));
        const vibePage = getVibeForCategories(cats);
        return {
          id,
          label: a.label,
          count: a.ids.size,
          tagline: getCategoryTagline(cats[0]),
          photo: photoRow ? photoOf(photoRow) : null,
          fallbackImage: getCategoryFallbackImage(cats[0]),
          accent: getCardAccent(cats[0]),
          // Same destination as the footer's vibe link when a vibe page
          // covers exactly these categories; otherwise the filtered list.
          href: vibePage
            ? `/${city}/vibe/${vibePage.id}`
            : `/${city}/cards?date=all&${cats.map((c) => `cat=${encodeURIComponent(c)}`).join('&')}`,
        };
      });
  }, [venues, city]);

  // Totals for the map and list buttons, from the rows already loaded (no extra fetch).
  const howStats = useMemo<HowStats>(() => {
    const venueIds = new Set<string>();
    const eventIds = new Set<string>();
    const areaSet = new Set<string>();
    let latest = '';
    venues.forEach((v) => {
      if (v.venue_id != null) venueIds.add(String(v.venue_id));
      if (v.event_id != null) eventIds.add(String(v.event_id));
      if (v.area) areaSet.add(v.area);
      if (typeof v.scrape_date === 'string' && v.scrape_date > latest) latest = v.scrape_date;
    });
    let refreshed: string | null = null;
    if (latest) {
      try {
        refreshed = new Date(latest).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: getCityConfig(city).timezone });
      } catch { refreshed = null; }
    }
    return { venues: venueIds.size, events: eventIds.size, areas: areaSet.size, refreshed };
  }, [venues, city]);

  // FAQ, venue call to action and footer carry the brand gold.
  const brandAccent = accentFromHex(T.accent);

  // Every live city. ALL_CITIES grows at runtime once /api/cities loads;
  // useCitiesVersion() re-renders the page when it does.
  // Stale cities (NEXT_PUBLIC_HOME_HIDDEN_CITIES) stay out of the home's pickers.
  const cityOptions: Array<[string, string]> = ALL_CITIES
    .filter((slug) => !isHomeCityHidden(slug, city))
    .map((slug) => [slug, getCityConfig(slug).displayName]);
  const cityConfig = getCityConfig(city);
  const cityName = cityConfig.displayName;
  // The city's calendar day, not the viewer's.
  const dateLabel = (() => {
    try {
      return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: cityConfig.timezone });
    } catch {
      return new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'short' });
    }
  })();

  const skeletonStyle = (w: string | number, h: string | number | undefined, extra?: React.CSSProperties): React.CSSProperties => ({
    width: w,
    height: h,
    background: `linear-gradient(90deg, ${HP.skeleton} 25%, ${HP.skeletonHi} 50%, ${HP.skeleton} 75%)`,
    backgroundSize: '200% 100%',
    animation: 'wmv-shimmer 1.4s infinite',
    borderRadius: 2,
    ...extra,
  });

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const openEvent = (e: any, source: string) => {
    if (!e.event_id) return;
    trackEvent('view_event', { event_id: e.event_id, venue_id: e.venue_id, place_id: e.place_id, event_date: e.event_date, source });
    router.push(`/${city}/event/${e.event_id}`);
  };

  const goMap = (source: string, query = '') => {
    trackEvent('nav_view_change', { from: 'home', to: 'map', source });
    router.push(`/${city}/map${query}`);
  };
  const goList = (source: string, query = '') => {
    trackEvent('nav_view_change', { from: 'home', to: 'cards', source });
    router.push(`/${city}/cards${query}`);
  };

  return (
    <main
      ref={mainRef}
      className="font-inter antialiased"
      style={{
        position: 'fixed',
        inset: 0,
        overflowY: 'auto',
        overflowX: 'hidden',
        WebkitOverflowScrolling: 'touch',
        background: HP.bg,
        color: HP.ink,
        ...homePaletteVars,
      }}
    >
      <style>{`
        @keyframes wmv-pulse { 0%,100%{opacity:1} 50%{opacity:0.4} }
        @keyframes wmv-spin { from{transform:rotate(0deg)} to{transform:rotate(360deg)} }
        @keyframes wmv-shimmer { 0%{background-position:200% 0} 100%{background-position:-200% 0} }
      `}</style>

      <div style={{ maxWidth: 430, margin: '0 auto', paddingBottom: 96 }}>

        <HomeMasthead city={city} from="home" />

        {/* The load failed: say so, instead of a page of zeros. */}
        {venueError && !loading && allVenues.length === 0 && <LoadError />}

        {/* § Map or list — the two ways in, with live totals */}
        <HomeMapOrList
          cityName={cityName}
          dateLabel={dateLabel}
          venueCount={howStats.venues}
          eventCount={howStats.events}
          loading={loading}
          onMap={() => goMap('home_top')}
          onList={() => goList('home_top')}
          dayCounts={[
            { label: 'Today', count: todayEvents.length, onClick: () => goList('home_top_today', '?date=today') },
            { label: 'Tomorrow', count: countOn([tomorrowStr]), onClick: () => goList('home_top_tomorrow', `?date=${tomorrowStr}`) },
            { label: 'This weekend', count: countOn(weekendDates), onClick: () => goList('home_top_weekend', `?date=${weekendDates[0] ?? 'today'}`) },
          ]}
        />

        {/* § Today's vibes — the fan, built from today's real categories */}
        <VibeFan
          key={fan.ds}
          title={fan.title}
          items={fan.items}
          rows={fan.rows}
          loading={loading}
          onExplore={(item, source) => {
            trackEvent('home_category_click', { city, category: item.id, count: item.count, source });
            // The "See N" link navigates itself; the front fan card doesn't.
            if (source === 'fan_card') router.push(item.href);
          }}
        />

        {/* § Today in <city> — all of today, not just the evening */}
        <section className="px-[18px] pt-16">
          <HomeSectionHeader
            font={HF.today}
            kicker={`Today · ${dateLabel}`}
            label={<span>Today in <em className="italic text-silver">{cityName}</em>{!loading && todayEvents.length > 0 && (
              <> <span className="text-silver-dim">&mdash;</span> <CountUp value={todayEvents.length} scrollRoot={mainRef} /></>
            )}</span>}
            sub="Everything on today, what’s still to come first."
          />
          {loading ? (
            <>
              <div className="flex gap-3 mb-3.5">
                {[0, 1].map(i => (
                  <div key={i} style={{ flex: '0 0 48%', aspectRatio: '3/4', ...skeletonStyle('100%', undefined, { borderRadius: 12 }) }} />
                ))}
              </div>
            </>
          ) : todayEvents.length > 0 ? (
            <>
              <div className="mb-3.5">
                <HScrollRail scrollKey="today">
                  {todayEvents.slice(0, RAIL_LIMIT).map((e) => (
                    <EventTile key={e.event_id || e.venue_id} event={e} width="48%" sizes="(max-width: 430px) 48vw, 206px"
                      liked={liked.has(String(e.event_id))} onLike={e.event_id ? () => toggle(String(e.event_id)) : undefined}
                      href={e.event_id ? `/${city}/event/${e.event_id}` : undefined}
                      onOpen={() => openEvent(e, 'today_scroller')} />
                  ))}
                  <RailEndTile width="48%" onMap={() => goMap('today_rail_end', '?date=today')} onList={() => goList('today_rail_end', '?date=today')} />
                </HScrollRail>
              </div>
            </>
          ) : (
            <p className={`${H4_LABEL} text-silver-dim text-center py-5`}>No events found for today</p>
          )}
        </section>

        {/* § Weekend — one row per day (Fri / Sat / Sun) */}
        {(loading || weekendByDay.some(d => d.events.length > 0)) && (
          <section className="px-[18px] pt-16">
            <HomeSectionHeader font={HF.weekend} kicker="This weekend" label="Weekend vibes" sub="Friday to Sunday, day by day. Tap a day for the full list." />
            {loading ? (
              <div className="flex gap-3 overflow-x-hidden">
                {Array.from({ length: 3 }).map((_, i) => (
                  <div key={i} className="flex-shrink-0 w-[180px]">
                    <div style={{ ...skeletonStyle(180, undefined, { borderRadius: 12 }), aspectRatio: '3/4' }} />
                    <div style={{ ...skeletonStyle(140, 10), marginTop: 8 }} />
                  </div>
                ))}
              </div>
            ) : (
              weekendByDay.filter(d => d.events.length > 0).map(({ ds, label, events }) => (
                <div key={ds} className="mb-5">
                  <button
                    onClick={() => {
                      trackEvent('home_weekend_day_click', { city, date: ds });
                      router.push(`/${city}/cards?date=${ds}`);
                    }}
                    className="w-full flex items-center justify-between pb-2.5"
                  >
                    <span className={`${HF.tileName} text-pale`}>{label}</span>
                    <span className={`${H4_LABEL} inline-flex items-center gap-1 text-silver`}>
                      {events.length} events
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </span>
                  </button>
                  <HScrollRail scrollKey={`weekend-${ds}`}>
                    {/* eslint-disable-next-line @typescript-eslint/no-explicit-any */}
                    {events.slice(0, RAIL_LIMIT).map((e: any) => (
                      <EventTile key={`${e.venue_id}-${ds}`} event={e} width={180} sizes="(max-width: 430px) 40vw, 172px"
                        liked={liked.has(String(e.event_id))} onLike={e.event_id ? () => toggle(String(e.event_id)) : undefined}
                        href={e.event_id ? `/${city}/event/${e.event_id}` : undefined}
                        onOpen={() => openEvent(e, 'weekend_rail')} />
                    ))}
                    <RailEndTile width={180} onMap={() => goMap('weekend_rail_end', `?date=${ds}`)} onList={() => goList('weekend_rail_end', `?date=${ds}`)} />
                  </HScrollRail>
                </div>
              ))
            )}
          </section>
        )}

        {/* § Areas */}
        <section className="px-[18px] pt-16">
          <HomeSectionHeader font={HF.areas} kicker="Where it’s happening" label="Busiest areas" sub="Neighbourhoods ranked by what’s coming up. Tap one to see it on the map." />
          {loading
            ? Array.from({ length: 5 }).map((_, i) => (
              <div key={i} className="grid items-center gap-3 py-3" style={{ gridTemplateColumns: '20px 1fr auto', borderBottom: `1px solid ${TILE_RULE}` }}>
                <div style={skeletonStyle(18, 10)} />
                <div style={skeletonStyle(140, 16)} />
                <div style={skeletonStyle(60, 10)} />
              </div>
            ))
            : areas.map((a, i) => (
              <NumberedRow key={a.label} index={i} label={a.label} meta={`${a.count} events`}
                href={`/${city}/map?area=${encodeURIComponent(a.label)}`}
                onClick={() => {
                  trackEvent('area_row_click', { area: a.label, city });
                  // Map view seeds ?area= into its filters — a spatial pick
                  // belongs on the map, not the list.
                  router.push(`/${city}/map?area=${encodeURIComponent(a.label)}`);
                }} />
            ))}
        </section>

        {/* § Pick your vibe — tiles ranked by upcoming count */}
        <HomeVibeTiles
          cityName={cityName}
          tiles={vibeTiles}
          loading={loading}
          scrollRoot={mainRef}
          onPick={(t) => trackEvent('home_category_click', { city, category: t.id, count: t.count, source: 'vibe_tile' })}
        />

        {serverSummary}

        <HomeFooter
          city={city}
          cities={cityOptions}
          vibeIds={loading ? undefined : liveVibeIds}
          accent={brandAccent}
          onBackToTop={() => mainRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}
        />
      </div>

      <NavPill city={city} active="home" />
    </main>
  );
}
