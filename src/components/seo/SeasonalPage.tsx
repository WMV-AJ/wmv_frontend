// Server-rendered New Year's Eve and Christmas pages, one per city. People
// search these weeks ahead ("new year party in bangalore 2027"), so the page
// lists every event on the season's dates, with nothing held back for the map.
import type { Metadata } from 'next';
import Link from 'next/link';
import SeoCardsPage from '@/components/seo/SeoCardsPage';
import JsonLd from '@/components/seo/JsonLd';
import ServerEventList, { SeoIntro } from '@/components/seo/ServerEventList';
import { getCityEvents, getCityServerConfig, type CityServerConfig } from '@/lib/server-data';
import { buildItemListSchema } from '@/lib/seo-schema';
import {
  cityToday, describeSources, formatDay, formatLongDate, groupByArea, seasonalList, THIN_PAGE_MIN_EVENTS,
  toSeoEvents, upcoming, type SeasonKind, type SeasonalList, type SeoEvent,
} from '@/lib/seo-events';
import { T } from '@/lib/theme/tokens';

/** An area gets its own "New Year parties in {area}" heading from this many events. */
const AREA_HEADING_MIN = 3;

interface SeasonData {
  cfg: CityServerConfig;
  today: string;
  season: SeasonalList;
  other: SeasonalList;
  /** Where the city's listings come from, in words. */
  from: string;
}

interface SeasonCopy {
  heading: string;
  title: string;
  description: string;
  answer: string;
  empty: string;
  listName: string;
}

const OTHER: Record<SeasonKind, SeasonKind> = { 'new-years-eve': 'christmas', christmas: 'new-years-eve' };

async function loadSeason(city: string, kind: SeasonKind): Promise<SeasonData> {
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const allUpcoming = upcoming(toSeoEvents(raw, cfg), today);
  return {
    cfg,
    today,
    season: seasonalList(kind, allUpcoming, today),
    other: seasonalList(OTHER[kind], allUpcoming, today),
    from: describeSources(allUpcoming.map((e) => e.raw)),
  };
}

function venueCount(events: SeoEvent[]): number {
  return new Set(events.map((e) => e.venue).filter(Boolean)).size;
}

function copyFor(kind: SeasonKind, data: SeasonData): SeasonCopy {
  const { cfg, today, season, from } = data;
  const name = cfg.displayName;
  const count = season.events.length;
  const venues = venueCount(season.events);
  const fresh = `read from ${from} and updated on ${formatLongDate(today)}`;

  if (kind === 'new-years-eve') {
    return {
      heading: `New Year parties in ${name}, 31 December ${season.year}`,
      title: `New Year party in ${name} ${season.year + 1}: every NYE event on one map | Where's My Vibe`,
      description: `New Year's Eve in ${name}, 31 Dec ${season.year}: parties, dinners and countdowns with entry and timing details, taken from ${from}.`,
      answer: `Where's My Vibe lists ${count} New Year's Eve events in ${name} for 31 December ${season.year}, across ${venues} venues, ${fresh}.`,
      empty: `Where's My Vibe has no New Year's Eve events listed in ${name} for 31 December ${season.year} yet. Venues announce them through December and the list is rebuilt every day.`,
      listName: `New Year's Eve events in ${name}, 31 December ${season.year}`,
    };
  }
  const earlier = season.earlier.length > 0
    ? `, and ${season.earlier.length} Christmas-themed events before the 24th`
    : '';
  return {
    heading: `Christmas events in ${name}`,
    title: `Christmas parties and events in ${name} ${season.year} | Where's My Vibe`,
    description: `Christmas in ${name}: parties, brunches, markets and dinners from 24 to 26 December ${season.year}, with details taken from ${from}.`,
    answer: `Where's My Vibe lists ${count} events in ${name} over Christmas, 24 to 26 December ${season.year}, across ${venues} venues${earlier}, ${fresh}.`,
    empty: `Where's My Vibe has no events listed in ${name} for 24 to 26 December ${season.year} yet. Venues announce them through December and the list is rebuilt every day.`,
    listName: `Christmas events in ${name}, 24 to 26 December ${season.year}`,
  };
}

function faqFor(kind: SeasonKind, name: string, from: string): Array<{ q: string; a: string }> {
  const first = kind === 'new-years-eve'
    ? {
        q: `Do New Year's Eve parties in ${name} need booking?`,
        a: 'Most do, and many charge a cover or sell packages. Each listing links to the venue\'s own post or ticket page, which has the price and how to book.',
      }
    : {
        q: `Which days does the ${name} Christmas list cover?`,
        a: 'Christmas Eve, Christmas Day and 26 December, followed by events with Christmas in their name that are held earlier in the month.',
      };
  return [
    first,
    {
      q: 'How often is the list updated?',
      a: `The ${name} list is rebuilt every day, and it grows through December as venues announce their plans.`,
    },
    {
      q: 'Where does this list come from?',
      a: `Where's My Vibe reads ${from} for ${name} every day and turns each listing into a dated entry.`,
    },
    {
      q: "Does Where's My Vibe sell tickets?",
      a: "No. Every listing links back to the venue's own post or ticket page. The site is free and needs no account.",
    },
  ];
}

export async function seasonalMetadata(city: string, kind: SeasonKind): Promise<Metadata> {
  const data = await loadSeason(city, kind);
  const copy = copyFor(kind, data);
  const path = `/${city}/${kind}`;
  return {
    title: copy.title,
    description: copy.description,
    alternates: { canonical: path },
    // A near-empty list is not worth a place in the index.
    ...(data.season.events.length < THIN_PAGE_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title: copy.title, description: copy.description, url: path, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title: copy.title, description: copy.description, images: ['/og-image-v2.png'] },
  };
}

/** 44px rows: each link is a full tap target (Arpit's pick 4, 9 Dec). */
const linkStyle = { color: T.ink, fontSize: 13, textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', minHeight: 44 } as const;
const subheadStyle = { fontSize: 15, fontWeight: 600, color: T.ink, margin: '0 0 8px' } as const;
const groupHeadStyle = { ...subheadStyle, margin: 0, padding: '12px 16px 0' } as const;

const CHRISTMAS_DAY_NAMES = ['Christmas Eve', 'Christmas Day', null];

interface Section {
  heading: string | null;
  events: SeoEvent[];
}

/** New Year's Eve is one night, so it is split by area; Christmas is three days, so by day. */
function sectionsFor(kind: SeasonKind, data: SeasonData): Section[] {
  const { cfg, season } = data;
  if (kind === 'christmas') {
    const days = season.dates
      .map((date, i): Section => ({
        heading: [CHRISTMAS_DAY_NAMES[i], formatDay(date)].filter(Boolean).join(', '),
        events: season.events.filter((e) => e.date === date),
      }))
      .filter((section) => section.events.length > 0);
    return season.earlier.length > 0
      ? [...days, { heading: `Christmas events in ${cfg.displayName} before 24 December`, events: season.earlier }]
      : days;
  }
  const groups = groupByArea(season.events, AREA_HEADING_MIN);
  if (groups.every((group) => group.area === null)) return [{ heading: null, events: season.events }];
  return groups.map((group): Section => ({
    heading: group.area ? `New Year parties in ${group.area}` : `More New Year parties in ${cfg.displayName}`,
    events: group.events,
  }));
}

export default async function SeasonalPage({ city, kind }: { city: string; kind: SeasonKind }) {
  const data = await loadSeason(city, kind);
  const { cfg, season, other, from } = data;
  const copy = copyFor(kind, data);
  const faq = faqFor(kind, cfg.displayName, from);
  const sections = sectionsFor(kind, data);
  const listed = sections.flatMap((section) => section.events);
  const itemList = buildItemListSchema(listed.map((e) => e.raw), city, copy.listName);
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
  const otherLabel = OTHER[kind] === 'christmas'
    ? `Christmas events in ${cfg.displayName}`
    : `New Year parties in ${cfg.displayName}`;

  const serverList = (
    <>
      {sections.map((section) => (
        <section key={section.heading ?? 'all'}>
          {section.heading && <h2 style={groupHeadStyle}>{section.heading}</h2>}
          <ServerEventList events={section.events} city={city} limit={section.events.length} />
        </section>
      ))}
    </>
  );
  const outro = (
    <div style={{ paddingBottom: 96 }}>
      <SeoIntro heading={copy.heading} answer={season.events.length > 0 ? copy.answer : copy.empty}>
        <p style={{ margin: '10px 0 0' }}>
          <Link href={`/${city}/map`} style={linkStyle}>Open the {cfg.displayName} map</Link>
        </p>
      </SeoIntro>
      <section style={{ padding: '8px 16px 16px' }}>
        <h2 style={subheadStyle}>More in {cfg.displayName}</h2>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
          {other.events.length > 0 && (
            <li><Link href={`/${city}/${OTHER[kind]}`} style={linkStyle}>{otherLabel}</Link></li>
          )}
          <li><Link href={`/${city}/tonight`} style={linkStyle}>Tonight in {cfg.displayName}</Link></li>
          <li><Link href={`/${city}/this-weekend`} style={linkStyle}>This weekend in {cfg.displayName}</Link></li>
          <li><Link href={`/${city}/free-events`} style={linkStyle}>Free events in {cfg.displayName}</Link></li>
        </ul>
      </section>

      <section style={{ padding: '8px 16px 8px' }}>
        <h2 style={subheadStyle}>Questions</h2>
        {faq.map((item) => (
          <div key={item.q} style={{ marginBottom: 14 }}>
            <h3 style={{ fontSize: 13, fontWeight: 600, color: T.ink, margin: '0 0 4px' }}>{item.q}</h3>
            <p style={{ fontSize: 13, lineHeight: 1.55, color: T.inkMuted, margin: 0 }}>{item.a}</p>
          </div>
        ))}
      </section>
    </div>
  );

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <JsonLd data={faqSchema} />
      <SeoCardsPage
        city={city}
        cityName={cfg.displayName}
        title={kind === 'christmas' ? 'Christmas' : "New Year's Eve"}
        eventIds={listed.map((e) => e.id)}
        withDates={true}
        serverList={serverList}
        outro={outro}
        from={`seo_${kind}`}
      />
    </>
  );
}
