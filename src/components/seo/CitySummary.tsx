// Server-rendered summary for a city's home page: today's count, the lists
// people search for, and today's events as plain links. The interactive home
// above it loads its data in the browser, so without this block the page's
// HTML names no events at all.
import Link from 'next/link';
import ServerEventList from '@/components/seo/ServerEventList';
import { postHeading, postsForCity } from '@/content/blog';
import { isInTown, townsFor } from '@/lib/areas';
import { groupVenues } from '@/lib/seo-venues';
import { VIBES_DATA, matchesVibe } from '@/config/vibes-data';
import type { CityServerConfig } from '@/lib/server-data';
import {
  addDays, describeSources, formatLongDate, nextWeekendDates, onDates, seasonalList, weekDates, weekendDates, type SeoEvent,
} from '@/lib/seo-events';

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
  const guides = postsForCity(city);
  const venues = new Set(events.map((e) => e.venue).filter(Boolean)).size;
  const tomorrow = onDates(events, [addDays(today, 1)]);
  const week = onDates(events, weekDates(today));
  const nextWeekend = onDates(events, nextWeekendDates(today));
  const newYear = seasonalList('new-years-eve', events, today).events;
  const christmas = seasonalList('christmas', events, today).events;
  const townLinks = townsFor(city)
    .map((town) => ({ town, count: events.filter((e) => isInTown(town, e.raw?.venue_address)).length }))
    .filter((entry) => entry.count > 0);
  const vibeLinks = VIBES_DATA
    .map((vibe) => ({ vibe, count: events.filter((e) => matchesVibe(e.raw, vibe)).length }))
    .filter((entry) => entry.count > 0);

  return (
    <section style={{ padding: '28px 16px 8px' }}>
      <h2 style={{ fontSize: 17, fontWeight: 600, color: ink, margin: 0 }}>
        Events and things to do in {cfg.displayName}
      </h2>
      <p style={{ fontSize: 13, lineHeight: 1.5, color: muted, margin: '6px 0 12px' }}>
        Where&rsquo;s My Vibe lists {events.length} upcoming events in {cfg.displayName} across {venues} venues,
        {tonight.length} of them today, read from {describeSources(events.map((e) => e.raw))} and updated
        on {formatLongDate(today)}.
      </p>
      <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
        <li><Link href={`/${city}/tonight`} style={linkStyle}>Tonight ({tonight.length})</Link></li>
        <li><Link href={`/${city}/tomorrow`} style={linkStyle}>Tomorrow ({tomorrow.length})</Link></li>
        <li><Link href={`/${city}/this-weekend`} style={linkStyle}>This weekend ({weekend.length})</Link></li>
        <li><Link href={`/${city}/this-week`} style={linkStyle}>This week ({week.length})</Link></li>
        <li><Link href={`/${city}/next-weekend`} style={linkStyle}>Next weekend ({nextWeekend.length})</Link></li>
        {free.length > 0 && (
          <li><Link href={`/${city}/free-events`} style={linkStyle}>Free entry ({free.length})</Link></li>
        )}
        {newYear.length > 0 && (
          <li><Link href={`/${city}/new-years-eve`} style={linkStyle}>New Year parties ({newYear.length})</Link></li>
        )}
        {christmas.length > 0 && (
          <li><Link href={`/${city}/christmas`} style={linkStyle}>Christmas events ({christmas.length})</Link></li>
        )}
        <li><Link href={`/${city}/events`} style={linkStyle}>All events ({events.length})</Link></li>
        <li><Link href={`/${city}/venues`} style={linkStyle}>All venues ({groupVenues(events).length})</Link></li>
        {townLinks.map(({ town, count }) => (
          <li key={town.slug}>
            <Link href={`/${city}/area/${town.slug}`} style={linkStyle}>{town.name} ({count})</Link>
          </li>
        ))}
        {vibeLinks.map(({ vibe, count }) => (
          <li key={vibe.id}>
            <Link href={`/${city}/vibe/${vibe.id}`} style={linkStyle}>{vibe.seoNoun} ({count})</Link>
          </li>
        ))}
      </ul>
      <div style={{ margin: '4px -16px 0' }}>
        <ServerEventList events={tonight.slice(0, TODAY_LIST_LIMIT)} city={city} />
      </div>
      {guides.length > 0 && (
        <>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: ink, margin: '22px 0 8px' }}>
            Guides for {cfg.displayName}
          </h2>
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
            {guides.map((post) => (
              <li key={post.slug}><Link href={`/blog/${post.slug}`} style={linkStyle}>{postHeading(post)}</Link></li>
            ))}
            <li><Link href="/blog" style={linkStyle}>All guides</Link></li>
          </ul>
        </>
      )}
    </section>
  );
}
