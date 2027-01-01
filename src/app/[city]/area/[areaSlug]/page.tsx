// Server wrapper for the area listing page: "Things to do in Dubai Marina".
// Renders the heading, a one-sentence answer and the event list as HTML, plus
// ItemList JSON-LD. The interactive cards live in ./AreaListClient.tsx.
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import AreaListClient from './AreaListClient';
import JsonLd from '@/components/seo/JsonLd';
import ServerEventList from '@/components/seo/ServerEventList';
import LeadIn from '@/components/seo/LeadIn';
import { humanizeSlug, slugifyArea, displayArea } from '@/lib/areas';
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
  events: SeoEvent[];
  /** Every upcoming event in the city, for the lead-in counts. */
  allUpcoming: SeoEvent[];
  /** False when no listing, past or upcoming, has ever been in an area with this address. */
  exists: boolean;
  sources: string;
}

async function loadAreaEvents(city: string, areaSlug: string): Promise<AreaEvents> {
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const all = toSeoEvents(raw, cfg);
  const inArea = all.filter((e) => e.area && slugifyArea(e.area) === areaSlug);
  return {
    allUpcoming: upcoming(all, today),
    cfg,
    today,
    areaName: inArea[0]?.area ?? humanizeSlug(areaSlug),
    events: upcoming(inArea, today),
    exists: inArea.length > 0,
    sources: describeSources(raw),
  };
}

/** "Bandra West, Mumbai"; Noida and Gurgaon are searched by the town name alone. */
function placeName(areaName: string, cityName: string): string {
  return /^(noida|gurgaon|gurugram)$/i.test(areaName.trim()) ? areaName : `${areaName}, ${cityName}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, areaSlug } = await params;
  const { cfg, today, areaName, events, sources } = await loadAreaEvents(city, areaSlug);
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
  const { cfg, today, areaName, events, allUpcoming, exists, sources } = await loadAreaEvents(city, areaSlug);
  if (!exists) {
    // An address made from the area's old raw name ("nakhlat-jumeira") moves
    // to the cleaned name's page; anything else is a real 404 (it used to
    // render "Things to do in Anything, Dubai" with a 200).
    const raw = await getCityEvents(city);
    const old = raw.find((row) => typeof row?.venue_area === 'string' && slugifyArea(row.venue_area) === areaSlug);
    const target = old ? slugifyArea(displayArea(old.venue_area)) : '';
    if (target && target !== areaSlug) permanentRedirect(`/${city}/area/${target}`);
    notFound();
  }
  const itemList = buildItemListSchema(events.map((e) => e.raw), city, `Things to do in ${areaName}`);
  // {count} is filled in by the client so the sentence and the header agree.
  const answerWithCount = `Where's My Vibe lists {count} things to do in ${areaName}, ${cfg.displayName} from today onward, read from ${sources} and updated on ${formatLongDate(today)}.`;
  const answerEmpty = `Where's My Vibe has nothing listed in ${areaName}, ${cfg.displayName} right now. The list is rebuilt every day from ${sources}.`;

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <AreaListClient
        heading={`Things to do in ${areaName}, ${cfg.displayName}`}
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
