// Server-rendered pages that answer the questions people type into a search
// box or ask an assistant: "what's on in Dubai tonight", "this weekend",
// "free events". One component, three routes per city. The URL is stable and
// the content changes every day.
import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingShell from '@/components/marketing/MarketingShell';
import JsonLd from '@/components/seo/JsonLd';
import ServerEventList, { SeoIntro } from '@/components/seo/ServerEventList';
import { VIBES_DATA, matchesVibe } from '@/config/vibes-data';
import { getCityEvents, getCityServerConfig, type CityServerConfig } from '@/lib/server-data';
import { buildItemListSchema } from '@/lib/seo-schema';
import {
  cityToday, dateRange, formatDay, formatLongDate, inCategory, onDates, shiftDate, THIN_PAGE_MIN_EVENTS, toSeoEvents,
  upcoming, weekendDates, type SeoEvent, describeSources } from '@/lib/seo-events';
import { T } from '@/lib/theme/tokens';

export type AnswerKind =
  | 'tonight' | 'this-weekend' | 'free-events'
  | 'tomorrow' | 'this-week' | 'concerts' | 'comedy' | 'parties';

/** Every answer route, in the order the city page links them. */
export const ANSWER_KINDS: readonly AnswerKind[] = [
  'tonight', 'this-weekend', 'tomorrow', 'this-week', 'concerts', 'comedy', 'parties', 'free-events',
];

interface AnswerData {
  cfg: CityServerConfig;
  today: string;
  events: SeoEvent[];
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

/**
 * The events a page lists. The sitemap calls this too, so a page and its
 * sitemap entry always agree on the count the thin-page rule checks.
 */
export function eventsFor(kind: AnswerKind, allUpcoming: SeoEvent[], today: string): SeoEvent[] {
  const week = dateRange(today, 7);
  switch (kind) {
    case 'tonight': return onDates(allUpcoming, [today]);
    case 'tomorrow': return onDates(allUpcoming, [shiftDate(today, 1)]);
    case 'this-weekend': return onDates(allUpcoming, weekendDates(today));
    case 'this-week': return onDates(allUpcoming, week);
    case 'free-events': return onDates(allUpcoming, week).filter((e) => e.free);
    case 'concerts': return onDates(allUpcoming, dateRange(today, 30)).filter((e) => inCategory(e, 'concerts'));
    case 'comedy': return onDates(allUpcoming, week).filter((e) => inCategory(e, 'comedy'));
    case 'parties': return onDates(allUpcoming, week).filter((e) => inCategory(e, 'parties'));
  }
}

async function loadAnswerData(city: string, kind: AnswerKind): Promise<AnswerData> {
  const [cfg, raw] = await Promise.all([getCityServerConfig(city), getCityEvents(city)]);
  const today = cityToday(cfg);
  const allUpcoming = upcoming(toSeoEvents(raw, cfg), today);
  return { cfg, today, events: eventsFor(kind, allUpcoming, today), allUpcoming };
}

/** "Fri 1 Jan to Thu 7 Jan", or one day. */
function span(days: readonly string[]): string {
  return days.length > 1 ? `${formatDay(days[0])} to ${formatDay(days[days.length - 1])}` : formatDay(days[0]);
}

/** Delhi is searched as "Delhi NCR"; titles and headings use that name, the URL keeps /delhi. */
function searchName(cfg: CityServerConfig): string {
  return cfg.slug === 'delhi' ? 'Delhi NCR' : cfg.displayName;
}

function copyFor(kind: AnswerKind, data: AnswerData): AnswerCopy {
  const { cfg, today, events } = data;
  const name = searchName(cfg);
  const n = events.length;
  const v = new Set(events.map((e) => e.venue).filter(Boolean)).size;
  // Worded from where this city's listings really come from (Delhi is ticketing sites only).
  const from = describeSources(data.allUpcoming.map((e) => e.raw));
  const updated = formatLongDate(today);
  const suffix = " | Where's My Vibe";
  const week = dateRange(today, 7);

  switch (kind) {
    case 'tonight':
      return {
        heading: `What's on in ${name} tonight`,
        title: `Events in ${name} today and tonight: parties, gigs, comedy${suffix}`,
        description: `Everything on in ${name} today, ${formatDay(today)}: club nights, live music, comedy and happy hours with times and entry details, read from ${from}.`,
        answer: `Where's My Vibe lists ${n} things on in ${name} today, ${formatDay(today)}, across ${v} venues, read from ${from} and updated on ${updated}. Each event shows its time, area and the entry price as the venue posted it; tap one for the venue's own post and the booking link, if it has one.`,
        empty: `Where's My Vibe has nothing listed in ${name} for today yet. The list is rebuilt every day from ${from}.`,
        listName: `What's on in ${name} tonight`,
      };
    case 'tomorrow': {
      const day = shiftDate(today, 1);
      return {
        heading: `Events in ${name} tomorrow`,
        title: `Events in ${name} tomorrow, ${formatDay(day)}${suffix}`,
        description: `Planning ahead? Every party, gig and show in ${name} tomorrow, ${formatDay(day)}, with times and entry details from ${from}.`,
        answer: `Where's My Vibe lists ${n} events in ${name} tomorrow, ${formatDay(day)}, across ${v} venues, read from ${from} and updated on ${updated}. Venues often post their plans the day before, so a few more usually appear by the evening.`,
        empty: `Where's My Vibe has nothing listed in ${name} for tomorrow yet. Venues often post the day before, so check back this evening.`,
        listName: `Events in ${name} tomorrow`,
      };
    }
    case 'this-weekend': {
      const days = weekendDates(today);
      return {
        heading: `Things to do in ${name} this weekend`,
        title: `Events in ${name} this weekend: things to do Fri to Sun${suffix}`,
        description: `Friday to Sunday in ${name}, ${span(days)}: club nights, concerts, comedy, brunches and markets, listed by day from ${from}.`,
        answer: `Where's My Vibe lists ${n} events in ${name} this weekend, ${span(days)}, across ${v} venues, read from ${from} and updated on ${updated}. Venues keep posting through the week, so the list grows as the weekend gets closer.`,
        empty: `Where's My Vibe has nothing listed in ${name} for this weekend yet. Venues usually post their weekend plans from Wednesday.`,
        listName: `Things to do in ${name} this weekend`,
      };
    }
    case 'this-week':
      return {
        heading: `Events in ${name} this week`,
        title: `Events in ${name} this week, ${span(week)}${suffix}`,
        description: `Every event in ${name} from today to ${formatDay(week[6])}, day by day: concerts, comedy, club nights, workshops and brunches, from ${from}.`,
        answer: `Where's My Vibe lists ${n} events in ${name} over the next 7 days, ${span(week)}, across ${v} venues, read from ${from} and updated on ${updated}. Venues post close to the date, so the later days fill up as the week goes on.`,
        empty: `Where's My Vibe has nothing listed in ${name} for the next 7 days yet.`,
        listName: `Events in ${name} this week`,
      };
    case 'concerts':
      return {
        heading: `Upcoming concerts in ${name}`,
        title: `Upcoming concerts in ${name} ${yearsLabel(today, 30)}: dates, venues and tickets${suffix}`,
        description: `Every concert in ${name} over the next 30 days, by date: artists, venues, start times and listed ticket prices, read from ${from}.`,
        answer: `Where's My Vibe lists ${n} concerts in ${name} over the next 30 days, at ${v} venues, from stadium shows to small-room gigs, read from ${from} and updated on ${updated}. Each one shows the date, venue, area, start time and the price as listed.`,
        empty: `Where's My Vibe has no concerts listed in ${name} for the next 30 days yet.`,
        listName: `Upcoming concerts in ${name}`,
      };
    case 'comedy':
      return {
        heading: `Comedy shows in ${name}`,
        title: `Stand-up comedy shows in ${name} today and this week${suffix}`,
        description: `Stand-up and comedy specials in ${name} over the next 7 days, by day: comedian, club, time and ticket price from ${from}.`,
        answer: `Where's My Vibe lists ${n} comedy shows in ${name} over the next 7 days, at ${v} venues, from headline specials to trial-run shows, read from ${from} and updated on ${updated}. Tonight's shows come first.`,
        empty: `Where's My Vibe has no comedy shows listed in ${name} for the next 7 days yet.`,
        listName: `Comedy shows in ${name}`,
      };
    case 'parties':
      return {
        heading: `Parties in ${name} tonight`,
        title: `Parties in ${name} tonight and this weekend: club nights${suffix}`,
        description: `Club nights, DJ sets and theme parties in ${name} tonight and this week, with entry, guest-list and couple rules as the venue posted them.`,
        answer: `Where's My Vibe lists ${n} parties and club nights in ${name} over the next 7 days, at ${v} venues, and tonight's are at the top. Each shows the start time and the entry as the venue wrote it; it was read from ${from} and updated on ${updated}.`,
        empty: `Where's My Vibe has no parties listed in ${name} for the next 7 days yet.`,
        listName: `Parties in ${name}`,
      };
    case 'free-events':
      return {
        heading: `Free entry events in ${name} this week`,
        title: `Free events in ${name} this week: free entry clubs and gigs${suffix}`,
        description: `Nights in ${name} where the venue itself posted "free entry", listed by day with the conditions it gave.`,
        answer: `Where's My Vibe lists ${n} events in ${name} this week where the venue wrote "free entry" in its own post, at ${v} venues, read from ${from} and updated on ${updated}. A price missing from a listing does not make it free, so those events are left out. Check the venue's post before you go, as free entry often has a cut-off time.`,
        empty: `Where's My Vibe has no events in ${name} marked as free entry this week. Venues do not always state the price, so the tonight list may still include free nights.`,
        listName: `Free events in ${name} this week`,
      };
  }
}

/** "2027", or "2027–2028" when the window runs into next year. */
function yearsLabel(today: string, days: number): string {
  const a = today.slice(0, 4);
  const b = shiftDate(today, days - 1).slice(0, 4);
  return a === b ? a : `${a}–${b}`;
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
    ...(data.events.length < THIN_PAGE_MIN_EVENTS ? { robots: { index: false, follow: true } } : {}),
    openGraph: { title: copy.title, description: copy.description, url: path, type: 'website', images: ['/og-image-v2.png'] },
    twitter: { card: 'summary_large_image', title: copy.title, description: copy.description, images: ['/og-image-v2.png'] },
  };
}

const linkStyle = { color: T.ink, fontSize: 13, textDecoration: 'underline' } as const;

/** Anchor text for links between the answer pages: the words each page's title leads with. */
export const SIBLING_LABEL: Record<AnswerKind, (city: string) => string> = {
  tonight: (c) => `Events in ${c} tonight`,
  tomorrow: (c) => `Events in ${c} tomorrow`,
  'this-weekend': (c) => `Things to do in ${c} this weekend`,
  'this-week': (c) => `Events in ${c} this week`,
  concerts: (c) => `Upcoming concerts in ${c}`,
  comedy: (c) => `Comedy shows in ${c}`,
  parties: (c) => `Parties in ${c}`,
  'free-events': (c) => `Free events in ${c} this week`,
};
const subheadStyle = { fontSize: 15, fontWeight: 600, color: T.ink, margin: '0 0 8px' } as const;

export default async function AnswerPage({ city, kind }: { city: string; kind: AnswerKind }) {
  const data = await loadAnswerData(city, kind);
  const { cfg, events, allUpcoming } = data;
  const copy = copyFor(kind, data);
  const faq = faqFor(kind, cfg.displayName, describeSources(allUpcoming.map((e) => e.raw)));
  const itemList = buildItemListSchema(events.map((e) => e.raw), city, copy.listName);
  const faqSchema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((item) => ({
      '@type': 'Question',
      name: item.q,
      acceptedAnswer: { '@type': 'Answer', text: item.a },
    })),
  };
  // Free events page: ticket-site "Free" listings, shown apart and left out of
  // the headline count and the thin-page count.
  const ticketSiteFree = kind === 'free-events'
    ? onDates(allUpcoming, dateRange(data.today, 7)).filter((e) => e.freeOnTicketSite)
    : [];
  const vibeLinks = VIBES_DATA
    .map((vibe) => ({ vibe, count: allUpcoming.filter((e) => matchesVibe(e.raw, vibe)).length }))
    .filter((entry) => entry.count > 0);
  const name = searchName(cfg);
  const count = (k: AnswerKind) => eventsFor(k, allUpcoming, data.today).length;
  // Lead-in: tonight and the weekend, the two lists whose visitors explore
  // most. The tonight page offers tomorrow instead of itself, the weekend
  // page this week.
  const leadIn: Array<{ kind: AnswerKind; label: string }> =
    kind === 'tonight'
      ? [{ kind: 'tomorrow', label: 'Tomorrow' }, { kind: 'this-weekend', label: 'This weekend' }]
      : kind === 'this-weekend'
        ? [{ kind: 'tonight', label: `Tonight in ${name}` }, { kind: 'this-week', label: 'This week' }]
        : [{ kind: 'tonight', label: `Tonight in ${name}` }, { kind: 'this-weekend', label: 'This weekend' }];
  const siblings = ANSWER_KINDS
    .filter((k) => k !== kind)
    .map((k) => ({ kind: k, label: SIBLING_LABEL[k](name), n: count(k) }))
    .filter((x) => x.n > 0);

  return (
    <MarketingShell>
      {itemList && <JsonLd data={itemList} />}
      <JsonLd data={faqSchema} />
      <SeoIntro heading={copy.heading} answer={events.length > 0 ? copy.answer : copy.empty}>
        <p style={{ margin: '10px 0 0', display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
          {leadIn.map((l) => (
            <Link key={l.kind} href={`/${city}/${l.kind}`} style={{ ...linkStyle, fontWeight: 600 }}>
              {l.label}: {count(l.kind)} events →
            </Link>
          ))}
        </p>
        <p style={{ margin: '8px 0 0' }}>
          <Link href={`/${city}/map`} style={linkStyle}>Open the {cfg.displayName} map</Link>
        </p>
      </SeoIntro>

      <ServerEventList events={events} city={city} />

      {ticketSiteFree.length > 0 && (
        <section style={{ padding: '0 0 8px' }}>
          <h2 style={{ ...subheadStyle, padding: '0 16px' }}>Listed as free on the ticket site; check for a cover at the door</h2>
          <ServerEventList events={ticketSiteFree} city={city} />
        </section>
      )}

      <section style={{ padding: '8px 16px 16px' }}>
        <h2 style={subheadStyle}>More in {cfg.displayName}</h2>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
          {siblings.map((s) => (
            <li key={s.kind}><Link href={`/${city}/${s.kind}`} style={linkStyle}>{s.label} ({s.n})</Link></li>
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
    </MarketingShell>
  );
}
