// Server-rendered summary for a city's home page: today's count, the lists
// people search for, and today's events as plain links. The interactive home
// above it loads its data in the browser, so without this block the page's
// HTML names no events at all.
import Link from 'next/link';
import ServerEventList from '@/components/seo/ServerEventList';
import { eventsFor, SIBLING_LABEL, type AnswerKind } from '@/components/seo/AnswerPage';
import { postsForCity } from '@/content/blog';
import { VIBES_DATA, matchesVibe } from '@/config/vibes-data';
import type { CityServerConfig } from '@/lib/server-data';
import { formatLongDate, onDates, weekendDates, type SeoEvent, describeSources } from '@/lib/seo-events';

const TODAY_LIST_LIMIT = 20;

const ink = 'var(--wmv-ink)';
const muted = 'var(--wmv-ink-muted)';
const linkStyle = { color: ink, fontSize: 13, textDecoration: 'underline' } as const;

interface Props {
  cfg: CityServerConfig;
  today: string;
  /** Every upcoming event in the city. */
  events: SeoEvent[];
}

export default function CitySummary({ cfg, today, events }: Props) {
  const city = cfg.slug;
  const tonight = onDates(events, [today]);
  const weekend = onDates(events, weekendDates(today));
  const free = events.filter((e) => e.free);
  // "Browse {City}": the evergreen pages, anchor text = the words their titles
  // lead with. Pages with nothing in them today are left out.
  const browseName = city === 'delhi' ? 'Delhi NCR' : cfg.displayName;
  const liveVibe = VIBES_DATA.find((v) => v.id === 'live');
  const browse = [
    ...(['tonight', 'this-weekend', 'concerts', 'comedy', 'parties', 'this-week'] as AnswerKind[])
      .filter((k) => eventsFor(k, events, today).length > 0)
      .map((k) => ({ href: `/${city}/${k}`, label: SIBLING_LABEL[k](browseName) })),
    ...(liveVibe && events.some((e) => matchesVibe(e.raw, liveVibe))
      ? [{ href: `/${city}/vibe/live`, label: `Live music in ${browseName}` }] : []),
  ];
  const guides = postsForCity(city);
  const vibeLinks = VIBES_DATA
    .map((vibe) => ({ vibe, count: events.filter((e) => matchesVibe(e.raw, vibe)).length }))
    .filter((entry) => entry.count > 0);

  return (
    <section style={{ padding: '28px 16px 8px' }}>
      <h2 style={{ fontSize: 17, fontWeight: 600, color: ink, margin: 0 }}>
        What&rsquo;s on in {cfg.displayName} today
      </h2>
      <p style={{ fontSize: 13, lineHeight: 1.5, color: muted, margin: '6px 0 12px' }}>
        Where&rsquo;s My Vibe lists {tonight.length} things on in {cfg.displayName} today and {events.length} from
        today onward, read from {describeSources(events.map((e) => e.raw))} and updated on {formatLongDate(today)}.
      </p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
        <li><Link href={`/${city}/tonight`} style={linkStyle}>Tonight ({tonight.length})</Link></li>
        <li><Link href={`/${city}/this-weekend`} style={linkStyle}>This weekend ({weekend.length})</Link></li>
        {free.length > 0 && (
          <li><Link href={`/${city}/free-events`} style={linkStyle}>Free entry ({free.length})</Link></li>
        )}
        {vibeLinks.map(({ vibe, count }) => (
          <li key={vibe.id}>
            <Link href={`/${city}/vibe/${vibe.id}`} style={linkStyle}>{vibe.seoNoun} ({count})</Link>
          </li>
        ))}
      </ul>
      <div style={{ margin: '4px -16px 0' }}>
        <ServerEventList events={tonight.slice(0, TODAY_LIST_LIMIT)} city={city} />
      </div>
      {browse.length > 0 && (
        <>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: ink, margin: '8px 0 8px' }}>Browse {browseName}</h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
            {browse.map((b) => (
              <li key={b.href}><Link href={b.href} style={linkStyle}>{b.label}</Link></li>
            ))}
          </ul>
        </>
      )}
      {guides.length > 0 && (
        // One line, so the city page looks as before apart from this link.
        <p style={{ margin: '12px 0 0' }}>
          <Link href="/blog" style={linkStyle}>Guides for {cfg.displayName} ({guides.length})</Link>
        </p>
      )}
    </section>
  );
}
