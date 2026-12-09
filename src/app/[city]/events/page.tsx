// Every upcoming event in a city by date, in pages. The dated lists stop at
// 60 entries, so this is the page that reaches the rest.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import SeoCardsPage from '@/components/seo/SeoCardsPage';
import ServerEventList, { SeoIntro } from '@/components/seo/ServerEventList';
import JsonLd from '@/components/seo/JsonLd';
import { buildItemListSchema } from '@/lib/seo-schema';
import { getCityEvents, getCityServerConfig, isKnownCity, type CityServerConfig } from '@/lib/server-data';
import { cityToday, formatDay, formatLongDate, THIN_PAGE_MIN_EVENTS, toSeoEvents, upcoming, type SeoEvent } from '@/lib/seo-events';
import { T } from '@/lib/theme/tokens';
import { VENUE_PAGES_LIVE } from '@/lib/live-pages/venues';

const PAGE_SIZE = 100;

interface Props {
  params: Promise<{ city: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
}

interface EventsData {
  cfg: CityServerConfig;
  today: string;
  all: SeoEvent[];
  page: number;
  pages: number;
  shown: SeoEvent[];
}

function pageNumber(raw: string | string[] | undefined): number {
  const value = Array.isArray(raw) ? raw[0] : raw;
  return value && /^\d{1,4}$/.test(value) ? Math.max(1, Number.parseInt(value, 10)) : 1;
}

async function loadEvents(city: string, rawPage: string | string[] | undefined): Promise<EventsData | null> {
  if (!(await isKnownCity(city))) return null;
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const all = upcoming(toSeoEvents(raw, cfg), today);
  const pages = Math.max(1, Math.ceil(all.length / PAGE_SIZE));
  const page = pageNumber(rawPage);
  // A page past the end is not a page: yesterday's page 30 must not stay indexed as an empty list.
  if (page > pages) return null;
  return { cfg, today, all, page, pages, shown: all.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE) };
}

function pagePath(city: string, page: number): string {
  return page <= 1 ? `/${city}/events` : `/${city}/events?page=${page}`;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ city }, { page: rawPage }] = await Promise.all([params, searchParams]);
  const data = await loadEvents(city, rawPage);
  if (!data) return { title: "Where's My Vibe", robots: { index: false, follow: true } };
  const cityName = data.cfg.displayName;
  const suffix = data.page > 1 ? `, page ${data.page}` : '';
  const title = `All upcoming events in ${cityName}, by date${suffix} | Where's My Vibe`;
  const description = `Every upcoming party, gig, comedy night and market in ${cityName} in date order, each with its venue, time and entry details.`;
  const path = pagePath(city, data.page);
  return {
    title,
    description,
    alternates: { canonical: path },
    ...(data.all.length < THIN_PAGE_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: path, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-image-v2.png'] },
  };
}

/** 44px rows: each link is a full tap target (Arpit's pick 4, 9 Dec). */
const linkStyle = { color: T.ink, fontSize: 13, textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', minHeight: 44 } as const;

export default async function EventsPage({ params, searchParams }: Props) {
  const [{ city }, { page: rawPage }] = await Promise.all([params, searchParams]);
  const data = await loadEvents(city, rawPage);
  if (!data) notFound();
  const { cfg, today, all, page, pages, shown } = data;
  const cityName = cfg.displayName;
  const venues = new Set(all.map((e) => e.venue).filter(Boolean)).size;
  const first = shown[0];
  const last = shown[shown.length - 1];
  const range = first && last ? ` This page covers ${formatDay(first.date)} to ${formatDay(last.date)}.` : '';
  const answer = all.length > 0
    ? `Where's My Vibe lists ${all.length} upcoming events in ${cityName} across ${venues} venues, updated on ${formatLongDate(today)}.${pages > 1 ? range : ''}`
    : `Where's My Vibe has no upcoming events listed in ${cityName} right now. The list is rebuilt every day.`;
  const itemList = buildItemListSchema(shown.map((e) => e.raw), city, `Upcoming events in ${cityName}`);

  const pageLinks = pages > 1 && (
    <nav aria-label="Pages" style={{ padding: '0 16px 24px' }}>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 14px' }}>
        {Array.from({ length: pages }, (_, index) => index + 1).map((number) => (
          <li key={number}>
            {number === page
              ? <span style={{ fontSize: 13, fontWeight: 600, color: T.ink }}>Page {number}</span>
              : <Link href={pagePath(city, number)} style={linkStyle}>Page {number}</Link>}
          </li>
        ))}
      </ul>
    </nav>
  );
  const outro = (
    <div style={{ paddingBottom: 96 }}>
      <SeoIntro heading={`All upcoming events in ${cityName}`} answer={answer}>
        {VENUE_PAGES_LIVE && (
          <p style={{ margin: '10px 0 0' }}>
            <Link href={`/${city}/venues`} style={linkStyle}>Every venue in {cityName}</Link>
          </p>
        )}
      </SeoIntro>
      {pageLinks}
    </div>
  );

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <SeoCardsPage
        city={city}
        cityName={cityName}
        title="All events"
        eventIds={all.map((e) => e.id)}
        withDates={true}
        startOnFirstDay={true}
        serverList={<ServerEventList events={shown} city={city} limit={PAGE_SIZE} />}
        outro={outro}
        from="seo_events"
      />
    </>
  );
}
