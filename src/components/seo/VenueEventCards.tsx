'use client';

// The venue page's event list and offers in the list page's card look
// (category-tinted tile, 3px accent top edge, 9:16 still on the right).
// A client component only because the card helpers live in a client module;
// it is rendered on the server like the rest of the page, so crawlers read
// every card as plain links.

import Link from 'next/link';
import { Clock, Gift, Sparkles, Ticket, type LucideIcon } from 'lucide-react';
import EventMedia from '@/components/shared/EventMedia';
import {
  H4_CHIP, H4_LABEL, TILE_RULE, getCardAccent, resolveAccentCategory,
} from '@/components/shared/card-style';
import { getShortDisplayName } from '@/lib/category-mappings';
import { cleanMediaUrl } from '@/lib/media-url';
import { formatDateLabel } from '@/lib/time-utils';

/** One event, reduced on the server to what a card shows. */
export interface VenueCardEvent {
  id: string;
  href: string;
  name: string;
  date: string;
  time: string | null;
  price: string | null;
  free: boolean;
  eventCategories: unknown;
  media1: unknown;
  mediaType1: unknown;
  media2: unknown;
  mediaType2: unknown;
}

export interface VenueCardOffer {
  description: string;
  timing: string | null;
}

export interface VenueCardOfferGroup {
  heading: string;
  offers: VenueCardOffer[];
}

const VIDEO_URL = /\.(mp4|mov|webm)(\?.*)?$/i;

function cardMedia(event: VenueCardEvent): { src: string | null; type: string | null; poster: string | null } {
  const first = cleanMediaUrl(event.media1);
  const second = cleanMediaUrl(event.media2);
  const src = first ?? second;
  const type = (first ? event.mediaType1 : event.mediaType2) as string | null;
  const sibling = src === first ? second : null;
  return { src, type: type ?? null, poster: sibling && !VIDEO_URL.test(sibling) ? sibling : null };
}

function VenueEventCard({ event, city, index }: { event: VenueCardEvent; city: string; index: number }) {
  const category = resolveAccentCategory({ event_categories: event.eventCategories });
  const accent = getCardAccent(category);
  const when = [formatDateLabel(event.date, city), event.time].filter(Boolean).join(' · ');
  const media = cardMedia(event);
  const price = event.free ? 'Free' : event.price;

  return (
    <li>
      <Link
        href={event.href}
        className="flex gap-3 rounded-2xl p-3"
        style={{
          background: accent.tileBg,
          borderTop: `3px solid ${accent.edge}`,
          borderRight: '1px solid var(--wmv-line)',
          borderBottom: '1px solid var(--wmv-line)',
          borderLeft: '1px solid var(--wmv-line)',
          boxShadow: `0 2px 20px var(--wmv-shadow), 0 0 16px ${accent.glow}`,
          textDecoration: 'none',
        }}
      >
        <div className="flex-1 min-w-0 flex flex-col">
          <h3 className="font-semibold uppercase text-[15px] leading-tight tracking-[-0.01em] line-clamp-2 text-pale" style={{ margin: 0 }}>
            {event.name}
          </h3>
          <span className={`${H4_LABEL} flex items-center gap-1.5 mt-1 text-silver`}>
            <Clock aria-hidden className="w-3 h-3 flex-shrink-0" style={{ color: accent.text }} />
            <span className="truncate">{when}</span>
          </span>
          {category && (
            <span
              className={`self-start mt-1.5 ${H4_CHIP} px-2.5 py-1 rounded-full whitespace-nowrap`}
              style={{ background: accent.soft, color: accent.text, border: `1px solid ${accent.border}` }}
            >
              {getShortDisplayName(category)}
            </span>
          )}
          {price && (
            <>
              <div aria-hidden className="mt-2" style={{ borderTop: `1px solid ${TILE_RULE}` }} />
              <span className="flex items-center gap-1.5 mt-1.5 text-[12px] leading-snug text-silver">
                <Ticket aria-hidden className="w-3.5 h-3.5 flex-shrink-0" style={{ color: accent.text }} />
                <span className="truncate">{price}</span>
              </span>
            </>
          )}
        </div>
        {media.src && (
          <div className="flex-shrink-0 w-[25%] max-w-[96px] self-start">
            <div className="relative w-full rounded-xl overflow-hidden" style={{ aspectRatio: '9 / 16', border: '1px solid var(--wmv-line)' }}>
              <EventMedia
                src={media.src}
                mediaType={media.type}
                alt={event.name}
                sizes="(max-width: 430px) 25vw, 96px"
                fill
                priority={index === 0}
                poster={media.poster}
              />
            </div>
          </div>
        )}
      </Link>
    </li>
  );
}

/** Every upcoming night at the venue, as list-page cards. */
export function VenueEventCards({ events, city }: { events: VenueCardEvent[]; city: string }) {
  if (events.length === 0) return null;
  return (
    <ul className="flex flex-col gap-3" style={{ listStyle: 'none', margin: 0, padding: '10px 16px 20px' }}>
      {events.map((event, index) => (
        <VenueEventCard key={event.id} event={event} city={city} index={index} />
      ))}
    </ul>
  );
}

/** This week's offers in the card's ruled Offers cell. */
/** Heading icons as the category chips use them (Happy Hour → clock, Ladies Night → sparkles). */
const OFFER_ICONS: Record<string, LucideIcon> = { 'Happy hour': Clock, "Ladies' night": Sparkles, Entry: Ticket };

export function VenueOfferCard({ groups }: { groups: VenueCardOfferGroup[] }) {
  if (groups.length === 0) return null;
  const accent = getCardAccent('');
  return (
    <div
      className="rounded-2xl p-3 mx-4 mt-2"
      style={{
        background: 'var(--wmv-surface)',
        border: '1px solid var(--wmv-line)',
        boxShadow: '0 2px 20px var(--wmv-shadow)',
      }}
    >
      <span className={`${H4_LABEL} flex items-center gap-1.5 text-silver-dim`}>
        <Gift aria-hidden className="w-3 h-3 flex-shrink-0" style={{ color: accent.text }} />
        Offers this week
      </span>
      <div className="mt-2 space-y-3">
        {groups.map((group, groupIndex) => (
          <div key={group.heading} style={groupIndex > 0 ? { borderTop: `1px solid ${TILE_RULE}`, paddingTop: 10 } : undefined}>
            <h3 className={`${H4_LABEL} text-pale flex items-center gap-1.5`} style={{ margin: 0 }}>
              {(() => { const Icon = OFFER_ICONS[group.heading] ?? Gift; return <Icon aria-hidden className="w-3.5 h-3.5 flex-shrink-0" style={{ color: accent.text }} />; })()}
              {group.heading}
            </h3>
            <ul className="mt-1 space-y-1.5" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {group.offers.map((offer) => (
                <li key={`${offer.description}|${offer.timing ?? ''}`} className="text-[13px] leading-snug text-silver">
                  {offer.description}
                  {offer.timing && <span className="text-[11px] text-silver-dim"> · {offer.timing}</span>}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    </div>
  );
}
