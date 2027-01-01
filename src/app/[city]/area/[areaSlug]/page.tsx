// Server wrapper for the area listing page: "Things to do in Dubai Marina".
// Renders the heading, a one-sentence answer and the event list as HTML, plus
// ItemList JSON-LD. The interactive cards live in ./AreaListClient.tsx.
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import AreaListClient from './AreaListClient';
import JsonLd from '@/components/seo/JsonLd';
import Link from 'next/link';
import MarketingShell from '@/components/marketing/MarketingShell';
import ServerEventList, { SeoIntro } from '@/components/seo/ServerEventList';
import LeadIn from '@/components/seo/LeadIn';
import { displayArea, humanizeSlug, slugifyArea, rowAreaLabel, townForSlug } from '@/lib/areas';
import { T } from '@/lib/theme/tokens';
import { getCityEvents, getCityServerConfig, type CityServerConfig } from '@/lib/server-data';
import { buildItemListSchema } from '@/lib/seo-schema';
import { citySearchName, cityToday, describeSources, formatLongDate, nextWeek, THIN_PAGE_MIN_EVENTS, toSeoEvents, upcoming, type SeoEvent } from '@/lib/seo-events';

interface Props {
  params: Promise<{ city: string; areaSlug: string }>;
}

interface AreaEvents {
  cfg: CityServerConfig;
  today: string;
  /** The area's real label from the data ("JBR"), or a title-cased slug when nothing matches. */
  areaName: string;
  /** A Delhi NCR town page (/delhi/area/noida) filled from venue_town. */
  isTownPage: boolean;
  events: SeoEvent[];
  /** Every upcoming event in the city, for the lead-in counts. */
  allUpcoming: SeoEvent[];
  /** False when no listing, past or upcoming, has ever been in an area with this address. */
  exists: boolean;
  sources: string;
  /**
   * An old address that is now more than one place ("sector-43" once towns
   * are known: Sector 43, Gurugram and Sector 43, Noida). Empty otherwise.
   */
  splits: AreaSplit[];
}

interface AreaSplit {
  slug: string;
  label: string;
  /** Upcoming events there. */
  count: number;
}

/** The places an old area address now stands for, when there is more than one. */
function splitsFor(raw: any[], all: SeoEvent[], today: string, areaSlug: string): AreaSplit[] {
  const labels = new Map<string, string>();
  for (const row of raw) {
    if (typeof row?.venue_area !== 'string' || slugifyArea(displayArea(row.venue_area)) !== areaSlug) continue;
    const label = rowAreaLabel(row);
    if (label) labels.set(slugifyArea(label), label);
  }
  labels.delete(areaSlug);
  if (labels.size < 2) return [];
  const soon = upcoming(all, today);
  return [...labels.entries()]
    .map(([slug, label]) => ({ slug, label, count: soon.filter((e) => e.area && slugifyArea(e.area) === slug).length }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

async function loadAreaEvents(city: string, areaSlug: string): Promise<AreaEvents> {
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const all = toSeoEvents(raw, cfg);
  // /delhi/area/noida: every row the backend placed in that town. Rows with
  // no town (all of them before the backfill) never match, so the page is a
  // 404 until the field exists, as today.
  const town = townForSlug(areaSlug);
  const inTown = town ? all.filter((e) => e.town === town) : [];
  const inArea = inTown.length > 0 ? inTown : all.filter((e) => e.area && slugifyArea(e.area) === areaSlug);
  return {
    allUpcoming: upcoming(all, today),
    cfg,
    today,
    areaName: inTown.length > 0 && town ? town : inArea[0]?.area ?? humanizeSlug(areaSlug),
    isTownPage: inTown.length > 0,
    events: upcoming(inArea, today),
    exists: inArea.length > 0,
    sources: describeSources(raw),
    splits: inArea.length > 0 ? [] : splitsFor(raw, all, today, areaSlug),
  };
}

/** "Bandra West, Mumbai"; the Delhi NCR towns are searched by the town name alone. */
function placeName(areaName: string, cityName: string): string {
  return /^(noida|gurgaon|gurugram|ghaziabad|faridabad)$/i.test(areaName.trim()) || endsWithTown(areaName)
    ? areaName : `${areaName}, ${cityName}`;
}

/** "Sector 43, Gurugram": the label already names its town (set from venue_town). */
function endsWithTown(areaName: string): boolean {
  return /,\s*(noida|gurugram|ghaziabad|faridabad)$/i.test(areaName.trim());
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, areaSlug } = await params;
  const { cfg, today, areaName, events, sources, splits } = await loadAreaEvents(city, areaSlug);
  if (splits.length > 0) {
    // A pointer page, not a listing: kept out of the index and the sitemap.
    const name = splits[0].label.split(',')[0];
    return {
      title: `${name}, ${citySearchName(city, cfg.displayName)}: ${splits.map((s) => s.label).join(' or ')} | Where's My Vibe`,
      description: `There is more than one ${name} in ${citySearchName(city, cfg.displayName)}. Pick ${splits.map((s) => s.label).join(' or ')} to see what's on there.`,
      robots: { index: false, follow: true },
    };
  }
  const place = placeName(areaName, citySearchName(city, cfg.displayName));
  const week = nextWeek(events, today);
  const venues = new Set(week.map((e) => e.venue).filter(Boolean)).size;
  const title = `Things to do in ${place}: events tonight and this week | Where's My Vibe`;
  const description = `What's on in ${place} tonight and this week: parties, live music, comedy and offers${venues ? ` at ${venues} venues` : ''}, with times and entry from ${sources}.`;

  return {
    title,
    description,
    alternates: { canonical: `/${city}/area/${areaSlug}` },
    // Thin-page rule on the next 7 days, as in sitemap.ts: far-off listings
    // do not make an area page worth indexing.
    ...(week.length < THIN_PAGE_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: `/${city}/area/${areaSlug}`, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-image-v2.png'] },
  };
}

export default async function AreaListPage({ params }: Props) {
  const { city, areaSlug } = await params;
  const { cfg, today, areaName, events, allUpcoming, exists, sources, isTownPage, splits } = await loadAreaEvents(city, areaSlug);
  if (splits.length > 0) return <AreaSplitPage city={city} cityName={citySearchName(city, cfg.displayName)} splits={splits} />;
  // /delhi/area/gurgaon → /delhi/area/gurugram, once rows carry the town.
  if (isTownPage && slugifyArea(areaName) !== areaSlug) permanentRedirect(`/${city}/area/${slugifyArea(areaName)}`);
  if (!exists) {
    // An address made from the area's old raw name ("nakhlat-jumeira") moves
    // to the cleaned name's page; anything else is a real 404 (it used to
    // render "Things to do in Anything, Dubai" with a 200).
    const raw = await getCityEvents(city);
    // Only when every such row now has the same name: "sector-43" in Delhi
    // is two places once towns are known (Noida and Gurugram), so it is a 404
    // rather than a guess.
    const targets = new Set(
      raw.filter((row) => typeof row?.venue_area === 'string' && slugifyArea(row.venue_area) === areaSlug)
        .map((row) => slugifyArea(rowAreaLabel(row)))
        .filter(Boolean),
    );
    const [target] = targets;
    if (targets.size === 1 && target !== areaSlug) permanentRedirect(`/${city}/area/${target}`);
    notFound();
  }
  const itemList = buildItemListSchema(events.map((e) => e.raw), city, `Things to do in ${areaName}`);
  // {count} is filled in by the client so the sentence and the header agree.
  // A town ("Noida") or a label with its town ("Sector 43, Gurugram") stands
  // alone; every other area reads as before ("Hauz Khas, Delhi").
  const answerPlace = isTownPage || endsWithTown(areaName) ? areaName : `${areaName}, ${cfg.displayName}`;
  const answerWithCount = `Where's My Vibe lists {count} things to do in ${answerPlace} from today onward, read from ${sources} and updated on ${formatLongDate(today)}.`;
  const answerEmpty = `Where's My Vibe has nothing listed in ${answerPlace} right now. The list is rebuilt every day from ${sources}.`;

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <AreaListClient
        heading={`Things to do in ${answerPlace}`}
        answerWithCount={answerWithCount}
        answerEmpty={answerEmpty}
        serverCount={events.length}
        cityName={cfg.displayName}
        serverList={<>
          <LeadIn city={city} cityName={citySearchName(city, cfg.displayName)} allUpcoming={allUpcoming} today={today} />
          <ServerEventList events={events} city={city} />
        </>}
      />
    </>
  );
}

const splitLinkStyle = { color: T.ink, fontSize: 16, fontWeight: 600, textDecoration: 'underline' } as const;

/** /delhi/area/sector-43 once it is two places: a link to each. */
function AreaSplitPage({ city, cityName, splits }: { city: string; cityName: string; splits: AreaSplit[] }) {
  const name = splits[0].label.split(',')[0];
  return (
    <MarketingShell>
      <SeoIntro
        heading={`${name}, ${cityName}`}
        answer={`There is more than one ${name} in ${cityName}. Pick the one you mean.`}
      >
        <ul style={{ listStyle: 'none', margin: '14px 0 0', padding: 0, display: 'grid', gap: 12 }}>
          {splits.map((s) => (
            <li key={s.slug}>
              <Link href={`/${city}/area/${s.slug}`} style={splitLinkStyle}>{s.label}</Link>
              <span style={{ color: T.inkMuted, fontSize: 14 }}> · {s.count === 1 ? '1 event' : `${s.count} events`}</span>
            </li>
          ))}
        </ul>
        <p style={{ margin: '16px 0 0' }}>
          <Link href={`/${city}/map`} style={{ color: T.ink, fontSize: 13, textDecoration: 'underline' }}>Open the map</Link>
        </p>
      </SeoIntro>
    </MarketingShell>
  );
}
