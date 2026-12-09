// Server wrapper for the area listing page: "Things to do in Dubai Marina".
// Renders the heading, a one-sentence answer and the event list as HTML, plus
// ItemList JSON-LD. The interactive cards live in ./AreaListClient.tsx.
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import AreaListClient from './AreaListClient';
import JsonLd from '@/components/seo/JsonLd';
import ServerEventList from '@/components/seo/ServerEventList';
import { findTown, humanizeSlug, isInTown, slugifyArea, displayArea } from '@/lib/areas';
import { getCityEvents, getCityServerConfig, type CityServerConfig } from '@/lib/server-data';
import { buildItemListSchema } from '@/lib/seo-schema';
import { cityToday, describeSources, formatLongDate, THIN_PAGE_MIN_EVENTS, toSeoEvents, upcoming, type SeoEvent } from '@/lib/seo-events';

interface Props {
  params: Promise<{ city: string; areaSlug: string }>;
}

interface AreaEvents {
  cfg: CityServerConfig;
  today: string;
  /** The area's real label from the data ("JBR"), or a title-cased slug when nothing matches. */
  areaName: string;
  events: SeoEvent[];
  /** False when no listing, past or upcoming, has ever been in an area with this address. */
  exists: boolean;
  sources: string;
  /** True for a town page (Noida, Gurgaon), which is titled by the town's name alone. */
  isTown: boolean;
}

async function loadAreaEvents(city: string, areaSlug: string): Promise<AreaEvents> {
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const town = findTown(city, areaSlug);
  const inArea = toSeoEvents(raw, cfg).filter((e) => (
    town ? isInTown(town, e.raw?.venue_address) : e.area && slugifyArea(e.area) === areaSlug
  ));
  return {
    cfg,
    today,
    isTown: Boolean(town),
    areaName: town?.name ?? inArea[0]?.area ?? humanizeSlug(areaSlug),
    events: upcoming(inArea, today),
    exists: inArea.length > 0,
    sources: describeSources(raw),
  };
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, areaSlug } = await params;
  const { cfg, areaName, events, sources, isTown } = await loadAreaEvents(city, areaSlug);
  const cityName = cfg.displayName;
  const place = isTown ? areaName : `${areaName}, ${cityName}`;
  const venues = new Set(events.map((e) => e.venue).filter(Boolean)).size;
  const title = `Things to do in ${place}: events tonight and this weekend | Where's My Vibe`;
  const description = `What's on in ${place}: parties, live music and comedy at ${venues} venues, with times and entry details taken from ${sources}.`;

  return {
    title,
    description,
    alternates: { canonical: `/${city}/area/${areaSlug}` },
    ...(events.length < THIN_PAGE_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: `/${city}/area/${areaSlug}`, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-image-v2.png'] },
  };
}

export default async function AreaListPage({ params }: Props) {
  const { city, areaSlug } = await params;
  const { cfg, today, areaName, events, exists, sources, isTown } = await loadAreaEvents(city, areaSlug);
  const place = isTown ? areaName : `${areaName}, ${cfg.displayName}`;
  if (!exists && !isTown) {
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
  const answerWithCount = `Where's My Vibe lists {count} upcoming events in ${place}, read from ${sources} and updated on ${formatLongDate(today)}.`;
  const answerEmpty = `Where's My Vibe has nothing listed in ${place} right now. The list is rebuilt every day from ${sources}.`;

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <AreaListClient
        heading={`Things to do in ${place}`}
        answerWithCount={answerWithCount}
        answerEmpty={answerEmpty}
        serverCount={events.length}
        cityName={cfg.displayName}
        serverList={<ServerEventList events={events} city={city} limit={events.length} />}
      />
    </>
  );
}
