// Server wrapper for the vibe listing page — the SEO "money page":
// "Brunches in Dubai", "Ladies nights in Mumbai", etc. Renders the heading,
// a one-sentence answer and the event list as HTML, plus ItemList JSON-LD.
// The interactive cards live in ./VibeListClient.tsx ('use client').
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import VibeListClient from './VibeListClient';
import JsonLd from '@/components/seo/JsonLd';
import ServerEventList from '@/components/seo/ServerEventList';
import LeadIn from '@/components/seo/LeadIn';
import { getVibeDataById, matchesVibe } from '@/config/vibes-data';
import { getCityEvents, getCityServerConfig, type CityServerConfig } from '@/lib/server-data';
import { buildItemListSchema } from '@/lib/seo-schema';
import { citySearchName, cityToday, describeSources, formatLongDate, THIN_PAGE_MIN_EVENTS, toSeoEvents, upcoming, type SeoEvent } from '@/lib/seo-events';

interface Props {
  params: Promise<{ city: string; vibeId: string }>;
}

type VibeData = NonNullable<ReturnType<typeof getVibeDataById>>;

async function loadVibeEvents(city: string, vibe: VibeData): Promise<{ cfg: CityServerConfig; today: string; events: SeoEvent[]; allUpcoming: SeoEvent[]; sources: string }> {
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const matching = raw.filter((e) => matchesVibe(e, vibe));
  return {
    cfg, today, events: upcoming(toSeoEvents(matching, cfg), today),
    allUpcoming: upcoming(toSeoEvents(raw, cfg), today), sources: describeSources(raw),
  };
}

/**
 * Vibes with their own search wording (EVERGREEN_PAGES_2027-01.md §3.9).
 * The rest keep the generic "{noun} in {City}" copy.
 */
const VIBE_COPY: Record<string, { title: (c: string) => string; description: (c: string, from: string) => string; heading: (c: string) => string }> = {
  live: {
    title: (c) => `Live music in ${c} tonight and this week`,
    description: (c, from) => `Live bands, singers, acoustic sets and gigs in ${c} tonight and over the coming days, with venue, time and entry from ${from}.`,
    heading: (c) => `Live music in ${c} tonight`,
  },
};

/** The app's Clubs list stays at /vibe/clubs; search is pointed at /parties, the word people type. */
function canonicalFor(city: string, vibeId: string): string {
  return vibeId === 'clubs' ? `/${city}/parties` : `/${city}/vibe/${vibeId}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, vibeId } = await params;
  const vibe = getVibeDataById(vibeId);

  if (!vibe) {
    const cfg = await getCityServerConfig(city);
    return { title: `Events in ${cfg.displayName} | Where's My Vibe`, robots: { index: false, follow: true } };
  }

  const { cfg, events, sources } = await loadVibeEvents(city, vibe);
  const name = citySearchName(city, cfg.displayName);
  const copy = VIBE_COPY[vibe.id];
  const title = copy ? `${copy.title(name)} | Where's My Vibe` : `${vibe.seoNoun} in ${name} — this week's picks | Where's My Vibe`;
  const description = copy
    ? copy.description(name, sources)
    : `Live list of ${vibe.seoNoun.toLowerCase()} in ${name}, updated daily from ${sources}. See what's on tonight and this week.`;
  const canonical = canonicalFor(city, vibeId);

  return {
    title,
    description,
    alternates: { canonical },
    // A near-empty list is not worth a place in the index.
    ...(events.length < THIN_PAGE_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title, description, url: canonical, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title, description, images: ['/og-image-v2.png'] },
  };
}

export default async function VibeListPage({ params }: Props) {
  const { city, vibeId } = await params;
  const vibe = getVibeDataById(vibeId);
  // A made-up vibe is a real 404, not a 200 page saying "Vibe not found".
  if (!vibe) notFound();

  const { cfg, today, events, allUpcoming, sources } = await loadVibeEvents(city, vibe);
  const searchName = citySearchName(city, cfg.displayName);
  const copy = VIBE_COPY[vibe.id];
  const noun = vibe.seoNoun.toLowerCase();
  const itemList = buildItemListSchema(events.map((e) => e.raw), city, `${vibe.seoNoun} in ${cfg.displayName}`);
  // {count} is filled in by the client: the number in this sentence and the
  // number in the page header are then the same one (they used to be counted
  // two different ways: "267 events" above "lists 117 club nights").
  const answerWithCount = `Where's My Vibe lists {count} ${noun} in ${cfg.displayName} from today onward, read from ${sources} and updated on ${formatLongDate(today)}.`;
  const answerEmpty = `Where's My Vibe has no ${noun} listed in ${cfg.displayName} right now. The list is rebuilt every day from ${sources}.`;

  return (
    <>
      {itemList && <JsonLd data={itemList} />}
      <VibeListClient
        heading={copy ? copy.heading(searchName) : `${vibe.seoNoun} in ${cfg.displayName}`}
        answerWithCount={answerWithCount}
        answerEmpty={answerEmpty}
        serverCount={events.length}
        cityName={cfg.displayName}
        serverList={<>
          <LeadIn city={city} cityName={searchName} allUpcoming={allUpcoming} today={today} />
          <ServerEventList events={events} city={city} />
        </>}
      />
    </>
  );
}
