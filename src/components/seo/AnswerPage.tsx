// Server-rendered pages that answer the questions people type into a search
// box or ask an assistant: "what's on in Dubai tonight", "this weekend",
// "free events". One component, three routes per city. The URL is stable and
// the content changes every day.
import type { Metadata } from 'next';
import Link from 'next/link';
import JsonLd from '@/components/seo/JsonLd';
import ServerEventList, { SeoIntro } from '@/components/seo/ServerEventList';
import SeoCardsPage from '@/components/seo/SeoCardsPage';
import { VIBES_DATA, matchesVibe } from '@/config/vibes-data';
import { getCityEvents, getCityServerConfig, type CityServerConfig } from '@/lib/server-data';
import { buildItemListSchema } from '@/lib/seo-schema';
import {
  addDays, cityToday, formatDay, formatLongDate, formatSpan, nextWeekendDates, onDates, seasonalList, THIN_PAGE_MIN_EVENTS,
  toSeoEvents, upcoming, weekDates, weekendDates,
  type SeoEvent, describeSources } from '@/lib/seo-events';
import { T } from '@/lib/theme/tokens';
import { MORE_LISTS_LIVE } from '@/lib/live-pages/more-lists';
import { SEASONAL_PAGES_LIVE } from '@/lib/live-pages/seasonal';

export type AnswerKind = 'tonight' | 'tomorrow' | 'this-weekend' | 'this-week' | 'next-weekend' | 'free-events';

interface AnswerData {
  cfg: CityServerConfig;
  today: string;
  /** The dates the list covers; empty for the free-entry list, which is not tied to a day. */
  dates: string[];
  events: SeoEvent[];
  /** Free-entry list only: free nights after this week, shown under the main list. */
  later: SeoEvent[];
  /** Every upcoming event in the city, for the links to other lists. */
  allUpcoming: SeoEvent[];
}

interface AnswerCopy {
  heading: string;
  title: string;
  description: string;
  answer: string;
  empty: string;
  listName: string;
}

/** Header titles; every answer page uses the live list page's cards and chips (Arpit, 9 Dec). */
const CARD_TITLES: Record<AnswerKind, string> = { tonight: 'Tonight', tomorrow: 'Tomorrow', 'this-weekend': 'This weekend', 'this-week': 'This week', 'next-weekend': 'Next weekend', 'free-events': 'Free events' };

function datesFor(kind: AnswerKind, today: string): string[] {
  switch (kind) {
    case 'tonight': return [today];
    case 'tomorrow': return [addDays(today, 1)];
    case 'this-weekend': return weekendDates(today);
    case 'next-weekend': return nextWeekendDates(today);
    default: return weekDates(today);
  }
}

async function loadAnswerData(city: string, kind: AnswerKind): Promise<AnswerData> {
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const allUpcoming = upcoming(toSeoEvents(raw, cfg), today);
  const dates = datesFor(kind, today);
  if (kind === 'free-events') {
    const free = allUpcoming.filter((e) => e.free);
    return { cfg, today, dates, events: onDates(free, dates), later: free.filter((e) => !dates.includes(e.date)), allUpcoming };
  }
  return { cfg, today, dates, events: onDates(allUpcoming, dates), later: [], allUpcoming };
}

function copyFor(kind: AnswerKind, data: AnswerData): AnswerCopy {
  const { cfg, today, events } = data;
  const name = cfg.displayName;
  const count = events.length;
  const venues = new Set(events.map((e) => e.venue).filter(Boolean)).size;
  // Worded from where this city's listings really come from (Delhi is ticketing sites only).
  const from = describeSources(data.allUpcoming.map((e) => e.raw));
  const source = `read from ${from} and updated on ${formatLongDate(today)}`;
  const span = formatSpan(data.dates);
  const brand = "| Where's My Vibe";

  if (kind === 'tomorrow') {
    return {
      heading: `Events in ${name} tomorrow`,
      title: `Events in ${name} tomorrow, ${span} ${brand}`,
      description: `Planning ahead? Every party, gig and show in ${name} tomorrow, ${span}, with times and entry details taken from ${from}.`,
      answer: `Where's My Vibe lists ${count} events in ${name} tomorrow, ${span}, across ${venues} venues, ${source}.`,
      empty: `Where's My Vibe has nothing listed in ${name} for tomorrow, ${span}, yet. Venues often announce a night only on the day itself.`,
      listName: `Events in ${name} tomorrow`,
    };
  }
  if (kind === 'next-weekend') {
    return {
      heading: `Things to do in ${name} next weekend`,
      title: `Events in ${name} next weekend, ${span} ${brand}`,
      description: `Next weekend in ${name}, ${span}: club nights, live music, comedy, brunches and markets, listed by day from ${from}.`,
      answer: `Where's My Vibe lists ${count} events in ${name} next weekend, ${span}, across ${venues} venues, ${source}.`,
      empty: `Where's My Vibe has nothing listed in ${name} for next weekend, ${span}, yet. Most venues post their plans in the week before.`,
      listName: `Events in ${name} next weekend`,
    };
  }
  if (kind === 'this-week') {
    return {
      heading: `Events in ${name} this week`,
      title: `Events in ${name} this week: parties, gigs and things to do ${brand}`,
      description: `The next seven days in ${name}, ${span}: parties, live music, comedy, brunches and markets, listed by day from ${from}.`,
      answer: `Where's My Vibe lists ${count} events in ${name} over the next seven days, ${span}, across ${venues} venues, ${source}.`,
      empty: `Where's My Vibe has nothing listed in ${name} for the next seven days yet. The list is rebuilt every day from ${from}.`,
      listName: `Events in ${name} this week`,
    };
  }
  if (kind === 'tonight') {
    return {
      heading: `What's on in ${name} tonight`,
      title: `What's on in ${name} tonight | Where's My Vibe`,
      description: `Everything on in ${name} today: club nights, live music, brunches, comedy and happy hours, read daily from ${from}.`,
      answer: `Where's My Vibe lists ${count} things on in ${name} today, ${formatDay(today)}, across ${venues} venues, ${source}.`,
      empty: `Where's My Vibe has nothing listed in ${name} for today yet. The list is rebuilt every day from ${from}.`,
      listName: `What's on in ${name} tonight`,
    };
  }
  if (kind === 'this-weekend') {
    const days = weekendDates(today);
    const span = days.length > 1 ? `${formatDay(days[0])} to ${formatDay(days[days.length - 1])}` : formatDay(days[0]);
    return {
      heading: `What's on in ${name} this weekend`,
      title: `What's on in ${name} this weekend | Where's My Vibe`,
      description: `Everything on in ${name} this weekend, Friday to Sunday: club nights, brunches, live music and more, read daily from ${from}.`,
      answer: `Where's My Vibe lists ${count} things on in ${name} this weekend, ${span}, across ${venues} venues, ${source}.`,
      empty: `Where's My Vibe has nothing listed in ${name} for this weekend yet. Venues usually post their weekend plans from Wednesday.`,
      listName: `What's on in ${name} this weekend`,
    };
  }
  const more = data.later.length > 0 ? `, and ${data.later.length} more after that` : '';
  return {
    heading: `Free entry events in ${name} this week`,
    title: `Free events in ${name} this week: free-entry nights | Where's My Vibe`,
    description: `Nights in ${name} where the venue itself posted "free entry", listed by day. Check the venue's post for any conditions before you go.`,
    answer: `Where's My Vibe lists ${count} events in ${name} this week where the venue wrote "free entry"${more}, ${source}. Check the venue's own listing before you go, as free entry often has a cut-off time.`,
    empty: data.later.length > 0
      ? `Where's My Vibe has no free-entry events in ${name} in the next seven days, and ${data.later.length} after that, ${source}.`
      : `Where's My Vibe has no events in ${name} marked as free entry right now. Venues do not always state the price, so the tonight list may still include free nights.`,
    listName: `Free entry events in ${name}`,
  };
}

function faqFor(kind: AnswerKind, name: string, from: string): Array<{ q: string; a: string }> {
  const shared = [
    {
      q: 'Where does this list come from?',
      a: `Where's My Vibe reads ${from} for ${name} every day and turns each listing into a dated entry.`,
    },
    {
      q: "Does Where's My Vibe sell tickets?",
      a: "No. Every listing links back to the venue's own post or ticket page. The site is free and needs no account.",
    },
  ];
  if (kind === 'free-events') {
    return [
      {
        q: `How do you know an event in ${name} is free?`,
        a: 'A listing appears here only when the venue itself wrote "free entry" in its post. Conditions such as a guest list or an entry cut-off time are set by the venue.',
      },
      ...shared,
    ];
  }
  return [
    {
      q: 'How often is the list updated?',
      a: `The ${name} list is rebuilt every day. Venues often announce a night only on the day itself, so it grows through the afternoon.`,
    },
    ...shared,
  ];
}

export async function answerMetadata(city: string, kind: AnswerKind): Promise<Metadata> {
  const data = await loadAnswerData(city, kind);
  const copy = copyFor(kind, data);
  const path = `/${city}/${kind}`;
  return {
    title: copy.title,
    description: copy.description,
    alternates: { canonical: path },
    // A near-empty list is not worth a place in the index.
    ...(data.events.length + data.later.length < THIN_PAGE_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title: copy.title, description: copy.description, url: path, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title: copy.title, description: copy.description, images: ['/og-image-v2.png'] },
  };
}

const linkStyle = { color: T.ink, fontSize: 13, textDecoration: 'underline' } as const;
const subheadStyle = { fontSize: 15, fontWeight: 600, color: T.ink, margin: '0 0 8px' } as const;

export default async function AnswerPage({ city, kind }: { city: string; kind: AnswerKind }) {
  const data = await loadAnswerData(city, kind);
  const { cfg, events, later, allUpcoming } = data;
  const copy = copyFor(kind, data);
  const faq = faqFor(kind, cfg.displayName, describeSources(allUpcoming.map((e) => e.raw)));
  const itemList = buildItemListSchema([...events, ...later].map((e) => e.raw), city, copy.listName);
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
  const vibeLinks = VIBES_DATA
    .map((vibe) => ({ vibe, count: allUpcoming.filter((e) => matchesVibe(e.raw, vibe)).length }))
    .filter((entry) => entry.count > 0);
  const seasonal = SEASONAL_PAGES_LIVE ? [
    { path: 'new-years-eve', label: `New Year parties in ${cfg.displayName}`, count: seasonalList('new-years-eve', allUpcoming, data.today).events.length },
    { path: 'christmas', label: `Christmas events in ${cfg.displayName}`, count: seasonalList('christmas', allUpcoming, data.today).events.length },
  ].filter((entry) => entry.count > 0) : [];
  const allSiblings: Array<{ kind: AnswerKind; label: string; more?: boolean }> = [
    { kind: 'tonight', label: `Tonight in ${cfg.displayName}` },
    { kind: 'tomorrow', label: `Tomorrow in ${cfg.displayName}`, more: true },
    { kind: 'this-weekend', label: `This weekend in ${cfg.displayName}` },
    { kind: 'this-week', label: `This week in ${cfg.displayName}`, more: true },
    { kind: 'next-weekend', label: `Next weekend in ${cfg.displayName}`, more: true },
    { kind: 'free-events', label: `Free events in ${cfg.displayName}` },
  ];
  const siblings = allSiblings.filter((s) => MORE_LISTS_LIVE || !s.more);

  // Free events also lists free entry after this week ('later'); every kind shows both as cards.
  const listed = [...events, ...later];
  const outro = (
    <div style={{ paddingBottom: 96 }}>
      <SeoIntro heading={copy.heading} answer={events.length > 0 ? copy.answer : copy.empty}>
        <p style={{ margin: '10px 0 0' }}>
          <Link href={`/${city}/map`} style={linkStyle}>Open the {cfg.displayName} map</Link>
        </p>
      </SeoIntro>

      <section style={{ padding: '8px 16px 16px' }}>
        <h2 style={subheadStyle}>More in {cfg.displayName}</h2>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
          {siblings.filter((s) => s.kind !== kind).map((s) => (
            <li key={s.kind}><Link href={`/${city}/${s.kind}`} style={linkStyle}>{s.label}</Link></li>
          ))}
          {seasonal.map((entry) => (
            <li key={entry.path}><Link href={`/${city}/${entry.path}`} style={linkStyle}>{entry.label} ({entry.count})</Link></li>
          ))}
          {vibeLinks.map(({ vibe, count }) => (
            <li key={vibe.id}>
              <Link href={`/${city}/vibe/${vibe.id}`} style={linkStyle}>{vibe.seoNoun} ({count})</Link>
            </li>
          ))}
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
        title={CARD_TITLES[kind]}
        eventIds={listed.map((e) => e.id)}
        withDates={kind !== 'tomorrow' && kind !== 'tonight'}
        serverList={<ServerEventList events={listed} city={city} limit={listed.length} />}
        outro={outro}
        from={`seo_${kind}`}
      />
    </>
  );
}
