'use client';

// Suggestion rows shared by the event page and the "this event has ended"
// page: one row per event (picture, name, day and time, kind, venue) and the
// "More tonight / this weekend in {city}" block with its two list links.
import Link from 'next/link';
import { ArrowUpRight, Clock, Music } from 'lucide-react';
import { getEventCategories } from '@/lib/category-utils';
import { getShortDisplayName } from '@/lib/category-mappings';
import { H4_LABEL, H4_CHIP, TILE_RULE, getCardAccent } from '@/components/shared/card-style';
import { formatDateLabel, formatTimeClean } from '@/lib/time-utils';
import EventMedia from '@/components/shared/EventMedia';
import { eventPath } from '@/lib/event-link';
import type { MoreEvents } from '@/lib/more-events';

export interface SuggestionEvent {
  event_id: string;
  event_slug?: string | null;
  event_name: string;
  event_date: string;
  event_time: string;
  venue_name: string;
  venue_name_original: string;
  venue_area?: string;
  media_url_1: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  event_categories?: any;
}

export const SECTION_CLS = 'text-[11px] uppercase font-extrabold tracking-[0.18em] mb-3 text-pale';

function startTime(eventTime: string): string {
  if (!eventTime) return '';
  return (eventTime.includes(' - ') ? eventTime.split(' - ')[0] : eventTime).trim();
}

export function SuggestionRow({ r, city, fallbackAccent }: { r: SuggestionEvent; city: string; fallbackAccent?: string }) {
  const start = startTime(r.event_time);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const cat = getEventCategories(r as any)[0]?.primary ?? null;
  const accent = cat ? getCardAccent(cat) : null;
  return (
    <Link
      href={eventPath(city, r) ?? `/${city}`}
      className="flex items-center gap-3 py-2.5"
      style={{ borderTop: `1px solid ${TILE_RULE}`, textDecoration: 'none', color: 'inherit' }}
    >
      <div className="relative flex-shrink-0 rounded-xl overflow-hidden" style={{ width: 55, height: 55, background: 'var(--wmv-action-bg)' }}>
        {r.media_url_1 ? (
          <EventMedia src={r.media_url_1} alt={r.event_name || ''} sizes="96px" fill lazyVideo />
        ) : (
          <div className="absolute inset-0 flex items-center justify-center">
            <Music className="w-5 h-5 text-silver-dim" />
          </div>
        )}
      </div>
      <div className="flex-1 min-w-0">
        <p className="font-inter font-semibold uppercase text-[13px] leading-tight tracking-[-0.01em] truncate text-pale">{r.event_name}</p>
        <p className={`${H4_LABEL} flex items-center gap-1.5 mt-1 text-silver`}>
          <Clock className="w-3 h-3 flex-shrink-0" style={{ color: accent?.text ?? fallbackAccent }} />
          <span className="truncate">{formatDateLabel(r.event_date, city)}{start ? ` · ${formatTimeClean(start)}` : ''}</span>
        </p>
        <p className="flex items-center gap-2 mt-1 min-w-0">
          {cat && accent && (
            <span className={`${H4_CHIP} px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0`} style={{ background: accent.soft, color: accent.text, border: `1px solid ${accent.border}` }}>
              {getShortDisplayName(cat)}
            </span>
          )}
          <span className="text-[12px] truncate text-silver">{r.venue_name_original || r.venue_name}</span>
        </p>
      </div>
      <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0 text-silver-dim" />
    </Link>
  );
}

export function moreHeading(more: MoreEvents): string {
  if (more.scope === 'tonight') return `More tonight in ${more.cityName}`;
  if (more.scope === 'weekend') return `More this weekend in ${more.cityName}`;
  return `Coming up in ${more.cityName}`;
}

const LINK_CLS = 'inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[12px] font-semibold';

/** "More tonight in Mumbai": the rows, then links to the tonight and weekend lists. */
export function MoreEventsBlock({ more, city, fallbackAccent }: { more: MoreEvents; city: string; fallbackAccent?: string }) {
  const linkStyle = { border: `1px solid ${TILE_RULE}`, color: 'inherit', textDecoration: 'none' };
  return (
    <div className="mt-6">
      <p className={SECTION_CLS} style={{ marginBottom: 4 }}>{moreHeading(more)}</p>
      {more.items.map((r) => <SuggestionRow key={r.event_id} r={r} city={city} fallbackAccent={fallbackAccent} />)}
      <div className="flex flex-wrap gap-2 mt-3">
        <Link href={more.tonightHref} className={LINK_CLS} style={linkStyle}>
          Everything on tonight in {more.cityName}
        </Link>
        <Link href={more.weekendHref} className={LINK_CLS} style={linkStyle}>
          This weekend in {more.cityName}
        </Link>
      </div>
    </div>
  );
}
