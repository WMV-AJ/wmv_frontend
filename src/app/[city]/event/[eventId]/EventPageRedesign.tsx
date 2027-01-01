'use client';

// ─────────────────────────────────────────────────────────────────────────────
// EventPageRedesign — the event detail screen.
//
// Render body for src/app/[city]/event/[eventId]/EventPageClient.tsx (same
// /api/event payload, same EventRecord + RelatedEvent shapes).
//
// It is laid out as the expanded card on the map and list (MobileEventCard):
// same header, category pill, venue line, ruled date item, two-column ruled
// detail grid, venue details and action bar, all through the shared helpers in
// @/components/shared/card-style. On top of the card it adds:
//
//   • the top image, full width and uncropped, with a scan beam on open
//   • "Where this came from" with the radar
//   • "You may also like"
//   • a gold button that falls back Book → Call venue → Directions
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import {
  ArrowLeft, ArrowUpRight, Bookmark, Building2, Calendar, Clock, DollarSign, FileText,
  Gift, Globe, Instagram, MapPin, Maximize2, Mic, Music, Navigation, Navigation2, Phone,
  ScanLine, Share2, Sparkles, Star, Tag, Ticket,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { getEventCategories } from '@/lib/category-utils';
import { getShortDisplayName } from '@/lib/category-mappings';
import {
  H4_LABEL, H4_CHIP, TILE_RULE, DEAL_LABELS, joinList, resolveAccentCategory, getCardAccent,
} from '@/components/shared/card-style';
import { shortenLocation } from '@/lib/format-location';
import { T } from '@/lib/theme/tokens';
import { formatPrice } from '@/config/cities.config';
import { goBack } from '@/lib/nav-back';
import Link from 'next/link';
import { formatDateLabel, formatDayShort, formatTimeClean, isEventHappeningNow } from '@/lib/time-utils';
import { toSafeUrl, toPhoneHref, formatPhone, displayUrl } from '@/lib/safe-url';
import { getCityDateString } from '@/lib/city-date';
import { PLACEHOLDER_IMAGE } from '@/lib/media-placeholder';
import { onSavedEventsChange, readSavedEvents, toggleSavedEvent } from '@/lib/saved-events';
import EventMedia, { videoThumbUrl } from '@/components/shared/EventMedia';

import { eventPath } from '@/lib/event-link';
import { trackEvent, trackOutbound, type OutboundContext } from '@/lib/analytics/track';
import type { MoreEvents } from '@/lib/more-events';
// ── Types (mirror EventPageClient.tsx) ───────────────────────────────────────

export interface EventRecord {
  id?: number | string;
  place_id?: string;
  venue_id: number;
  venue_name: string;
  venue_name_original: string;
  venue_area: string;
  venue_address: string;
  venue_phone: string;
  venue_website: string;
  venue_category: string;
  venue_rating: number;
  venue_rating_count: number;
  venue_highlights: string;
  venue_atmosphere: string;
  venue_final_instagram: string;
  event_id: string;
  event_slug?: string | null;
  event_date: string;
  event_name: string;
  event_time: string;
  artist: string;
  music_genre: string;
  event_vibe: string;
  ticket_price: string;
  special_offers: string;
  website_social?: string;
  confidence_score: number;
  analysis_notes: string;
  event_categories: any;
  attributes: any;
  media_url_1: string;
  media_type_1: string;
  media_url_2: string;
  media_type_2: string;
  deals: any;
  instagram_id: string;
  swipe_link_url?: string | null;
  venue_lat?: number;
  venue_lng?: number;
  scanned_at?: string | null;
  /** Where the event was read from: instagram_story, instagram_post, website_bookmyshow… */
  source_type?: string | null;
}

export interface RelatedEvent {
  event_id: string;
  event_slug?: string | null;
  event_name: string;
  event_date: string;
  event_time: string;
  venue_name: string;
  venue_name_original: string;
  venue_area: string;
  media_url_1: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  event_categories?: any;
}

// ── Constants used by this screen only ────────────────────────────────────────
// The look itself comes from the expanded card on the map and list
// (MobileEventCard) through @/components/shared/card-style, so the three
// cannot drift apart.

const OK = 'color-mix(in srgb, #4ade80, #000 var(--wmv-accent-darken, 0%))';          // confidence bar
const IG = '#E1306C';          // Instagram brand
const LINK = 'color-mix(in srgb, #60a5fa, #000 var(--wmv-accent-darken, 0%))';
const VENUE_ICON = 'rgba(156, 163, 175, 0.7)';

// ── Helpers (same parsing rules as EventPageClient.tsx) ──────────────────────

function parseTime(eventTime: string): { start: string; end: string } {
  if (!eventTime) return { start: '', end: '' };
  if (eventTime.includes(' - ')) {
    const [s, e] = eventTime.split(' - ');
    return { start: s?.trim() || '', end: e?.trim() || '' };
  }
  return { start: eventTime.trim(), end: '' };
}

function parseKeyedList(value: string | null | undefined): string[] {
  if (!value) return [];
  try {
    const parsed = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed.map((o: any) => (typeof o === 'string' ? o : Object.keys(o)[0])).filter(Boolean);
    }
  } catch { /* not JSON */ }
  return [value];
}

function isVidUrl(u?: string | null) {
  return !!u && /\.(mp4|mov|webm)$/i.test(u);
}

/** Names of the ticketing sites we read, keyed by the part after "website_". */
const SOURCE_NAMES: Record<string, string> = {
  bookmyshow: 'BookMyShow', district: 'District', allevents: 'AllEvents', highape: 'HighApe',
  sortmyscene: 'SortMyScene', platinumlist: 'Platinumlist', skillbox: 'Skillbox',
  virgintickets: 'Virgin Tickets', eventbrite: 'Eventbrite',
};

/** "high_energy" → "High Energy", "chill" → "Chill"; text with capitals is left as written. */
function prettyTag(tag: string): string {
  const spaced = tag.replace(/_/g, ' ').trim();
  return /[A-Z]/.test(spaced) ? spaced : spaced.replace(/\b[a-z]/g, ch => ch.toUpperCase());
}

/** "12 min ago" from an ISO timestamp; falls back to a neutral string. */
function agoLabel(iso?: string | null): string {
  if (!iso) return 'recently';
  const mins = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins} min ago`;
  const hrs = Math.round(mins / 60);
  return hrs < 24 ? `${hrs} hr ago` : `${Math.round(hrs / 24)} d ago`;
}

// ── Screen ───────────────────────────────────────────────────────────────────

export default function EventPageRedesign({
  event, related = [], more = null,
}: { event: EventRecord; related?: RelatedEvent[]; more?: MoreEvents | null }) {
  const router = useRouter();
  const params = useParams();
  const city = (params?.city as string) || 'dubai';

  const [saved, setSaved] = useState(false);
  // "Live now" and "12 min ago" depend on the clock, which differs between
  // the server and the phone. They are filled in after the page has mounted.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);

  // view_event once per event opened. Before this it only fired for a tap on
  // the city home page, so visitors landing here from search or a shared link
  // were never counted. `landed` says whether they arrived from outside.
  const viewedId = event.event_id ?? event.id;
  useEffect(() => {
    if (viewedId == null) return;
    let landed = true;
    try { landed = !document.referrer || new URL(document.referrer).host !== window.location.host; } catch { /* keep true */ }
    trackEvent('view_event', {
      event_id: viewedId, venue_id: event.venue_id, place_id: event.place_id, event_date: event.event_date,
      source: 'event_page', landed,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [viewedId]);
  const [lightbox, setLightbox] = useState<{ url: string; isVideo: boolean } | null>(null);
  const [detailsOpen, setDetailsOpen] = useState(false);

  // Saves are device-local until accounts land; the same list the home hearts use.
  useEffect(() => {
    const sync = () => setSaved(readSavedEvents().has(String(event.event_id)));
    sync();
    return onSavedEventsChange(sync);
  }, [event.event_id]);

  const toggleSaved = () => setSaved(toggleSavedEvent(event.event_id));

  const time = parseTime(event.event_time);
  const isLive = mounted && isEventHappeningNow(time.start, time.end, event.event_date);
  const venueName = event.venue_name_original || event.venue_name || 'Venue';
  const handle = (event.venue_final_instagram || venueName).replace(/^@/, '').toLowerCase();

  const heroUrl = event.media_url_1 || event.media_url_2;
  const heroIsVideo = event.media_type_1?.toUpperCase() === 'VIDEO' || isVidUrl(heroUrl);
  const hasSecondMedia = !!event.media_url_2 && event.media_url_2 !== event.media_url_1;
  const siblingImage = !isVidUrl(event.media_url_2) ? event.media_url_2 : (!isVidUrl(event.media_url_1) ? event.media_url_1 : undefined);

  const genres = event.music_genre ? event.music_genre.split(',').map(g => g.trim()).filter(Boolean) : [];
  const artists = event.artist ? event.artist.split(/[|,]/).map(a => a.trim()).filter(Boolean) : [];
  const vibes = event.event_vibe ? event.event_vibe.split('|').map(v => v.trim()).filter(Boolean) : [];
  const venueCategories = parseKeyedList(event.venue_category);
  const highlights = parseKeyedList(event.venue_highlights);
  const atmosphere = parseKeyedList(event.venue_atmosphere);
  // Null when the source gave no price; the Entry cell is then left out.
  const priceText = event.ticket_price ? formatPrice(event.ticket_price as any, city) : null;
  const offerText = event.special_offers && !event.special_offers.toLowerCase().includes('no special')
    ? event.special_offers : '';

  const attrs = (() => {
    try {
      const parsed = typeof event.attributes === 'string' ? JSON.parse(event.attributes) : event.attributes;
      const out: { label: string; type: string }[] = [];
      (['venue', 'energy', 'status', 'timing'] as const).forEach(k => {
        (Array.isArray(parsed?.[k]) ? parsed[k] : []).forEach((label: string) => out.push({ label, type: k }));
      });
      return out;
    } catch { return []; }
  })();

  const deals = (() => {
    try {
      const parsed = typeof event.deals === 'string' ? JSON.parse(event.deals) : event.deals;
      return Array.isArray(parsed) ? parsed : [];
    } catch { return []; }
  })();

  // ── Primary CTA fallback chain: Book → Call venue → Directions ─────────────
  // These fields are free text, so each is checked before it becomes a link:
  // website_social holds a phone number on about a third of events.
  const bookingUrl = toSafeUrl(event.swipe_link_url);
  const eventSiteUrl = toSafeUrl(event.website_social);
  const venueSiteUrl = toSafeUrl(event.venue_website);
  const phoneText = event.venue_phone || (eventSiteUrl ? '' : (toPhoneHref(event.website_social) ? event.website_social : ''));
  const phoneHref = toPhoneHref(phoneText);
  const hasBooking = !!bookingUrl;
  const hasPhone = !!phoneHref;

  // Where the listing came from, in words that are true for its source.
  const sourceKey = (event.source_type || '').toLowerCase();
  const isWebsiteSource = sourceKey.startsWith('website_');
  const sourceSite = isWebsiteSource ? (SOURCE_NAMES[sourceKey.slice(8)] || prettyTag(sourceKey.slice(8))) : '';
  const sourceLine = isWebsiteSource
    ? `Listed on ${sourceSite}`
    : event.venue_final_instagram
      ? `Read from @${handle}’s ${sourceKey === 'instagram_post' ? 'post' : 'story'}`
      : 'Read from the venue’s Instagram';

  // Suggestions must not be in the past (the backend can return yesterday's
  // for a few hours after the city's midnight).
  const today = getCityDateString(city);
  const upcomingRelated = related.filter(r => !r.event_date || r.event_date.slice(0, 10) >= today);
  // Nothing twice: rows already in the "more" block leave "You may also like".
  const moreIds = new Set((more?.items ?? []).map(r => String(r.event_id)));
  const alsoLike = upcomingRelated.filter(r => !moreIds.has(String(r.event_id)));
  const moreHeading = more
    ? more.scope === 'tonight' ? `More tonight in ${more.cityName}`
      : more.scope === 'weekend' ? `More this weekend in ${more.cityName}`
      : `Coming up in ${more.cityName}`
    : '';
  const moreLinkCls = 'inline-flex items-center gap-1 rounded-full px-3.5 py-2 text-[12px] font-semibold';
  const moreLinkStyle = { border: `1px solid ${TILE_RULE}`, color: 'inherit', textDecoration: 'none' };


  // One suggestion row, as in "You may also like".
  const renderRow = (r: RelatedEvent) => {
    const rt = parseTime(r.event_time);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const rCat = getEventCategories(r as any)[0]?.primary ?? null;
    const rAccent = rCat ? getCardAccent(rCat) : null;
    return (
      <Link
        key={r.event_id}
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
            <Clock className="w-3 h-3 flex-shrink-0" style={{ color: rAccent?.text ?? accent.text }} />
            <span className="truncate">{formatDateLabel(r.event_date, city)}{rt.start ? ` · ${formatTimeClean(rt.start)}` : ''}</span>
          </p>
          <p className="flex items-center gap-2 mt-1 min-w-0">
            {rCat && rAccent && (
              <span className={`${H4_CHIP} px-2 py-0.5 rounded-full whitespace-nowrap flex-shrink-0`} style={{ background: rAccent.soft, color: rAccent.text, border: `1px solid ${rAccent.border}` }}>
                {getShortDisplayName(rCat)}
              </span>
            )}
            <span className="text-[12px] truncate text-silver">{r.venue_name_original || r.venue_name}</span>
          </p>
        </div>
        <ArrowUpRight className="w-3.5 h-3.5 flex-shrink-0 text-silver-dim" />
      </Link>
    );
  };

  // Every tap that leaves the page says which event it was about.
  const trackCtx: OutboundContext = {
    event_id: event.event_id ?? event.id, venue_id: event.venue_id, place_id: event.place_id,
    venue_name: venueName, surface: 'event_page',
  };
  const openInstagram = () => {
    const ig = event.venue_final_instagram;
    if (!ig) return;
    const url = ig.startsWith('http') ? ig : `https://instagram.com/${ig.replace('@', '')}`;
    trackOutbound(url, { ...trackCtx, control: 'instagram_icon' }, 'instagram');
    window.open(url, '_blank');
  };
  const openDirections = (control = 'directions_icon') => {
    let url = '';
    if (event.venue_lat && event.venue_lng) {
      const q = encodeURIComponent(venueName);
      url = `https://www.google.com/maps/dir/?api=1&destination=${event.venue_lat},${event.venue_lng}&query=${q}`;
    } else if (event.venue_address) {
      url = `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(event.venue_address)}`;
    }
    if (!url) return;
    trackOutbound(url, { ...trackCtx, control }, 'maps');
    window.open(url, '_blank');
  };
  const call = (control = 'call_icon') => {
    if (!phoneHref) return;
    trackOutbound(phoneHref, { ...trackCtx, control }, 'phone');
    window.location.href = phoneHref;
  };
  const book = () => {
    if (!bookingUrl) return;
    trackOutbound(bookingUrl, { ...trackCtx, control: 'book_button' }, 'ticket');
    window.open(bookingUrl, '_blank', 'noopener,noreferrer');
  };
  const share = async () => {
    const url = typeof window !== 'undefined' ? window.location.href : '';
    const base = { event_id: trackCtx.event_id, venue_id: trackCtx.venue_id, place_id: trackCtx.place_id, event_date: event.event_date, surface: 'event_page' };
    if (navigator.share) {
      try { await navigator.share({ title: event.event_name, url }); trackEvent('share_event', { ...base, method: 'native' }); return; }
      catch (err) {
        // AbortError: the visitor closed the share sheet.
        if ((err as { name?: string })?.name === 'AbortError') { trackEvent('share_event', { ...base, method: 'native_cancelled' }); return; }
      }
    }
    try { await navigator.clipboard.writeText(url); trackEvent('share_event', { ...base, method: 'copy_link' }); } catch { /* ignore */ }
  };

  const primary = hasBooking
    ? { label: 'Book', Icon: Ticket, onClick: book }
    : hasPhone
      ? { label: 'Call venue', Icon: Phone, onClick: () => call('call_button') }
      : { label: 'Directions', Icon: Navigation, onClick: () => openDirections('directions_button') };

  const iconOnlyDirections = hasBooking || hasPhone;   // hidden when Directions is primary
  const iconOnlyCall = hasPhone && hasBooking;         // hidden when Call is primary

  // ── The expanded card's type system (see MobileEventCard) ──────────────────
  const accentCategory = resolveAccentCategory(event);
  const accent = getCardAccent(accentCategory);
  const labelCls = `${H4_LABEL} text-silver-dim`;
  const valueCls = 'font-inter font-[550] text-[14px] leading-snug mt-1 text-pale';
  const longCls = 'text-[12px] leading-relaxed mt-1 text-silver';
  const sectionCls = 'text-[11px] uppercase font-extrabold tracking-[0.18em] mb-3 text-pale';
  const venueRowCls = 'text-[13px] leading-relaxed text-silver';

  // event_time sometimes carries a date ("25/07/2026"); that is not a time.
  const hasRealTime = !!time.start && !/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(time.start);
  const timeLabel = hasRealTime
    ? `${formatTimeClean(time.start)}${time.end ? ` – ${formatTimeClean(time.end)}` : ''}`
    : '';
  const [dayPart, datePart] = (() => {
    const short = formatDayShort(event.event_date);          // "Sat 12 Dec"
    const at = short.indexOf(' ');
    return at > 0 && /^[A-Za-z]{3},?$/.test(short.slice(0, at)) ? [short.slice(0, at).replace(',', ''), short.slice(at + 1)] : ['', short];
  })();

  const categories: Array<{ primary?: string; secondary?: string }> =
    Array.isArray(event.event_categories) ? event.event_categories.filter((c: { primary?: string }) => c?.primary) : [];

  const cell = (key: string, Icon: LucideIcon, label: string, body: React.ReactNode, wide = false) => (
    <div key={key} className={`pt-2.5 pb-3 min-w-0 ${wide ? 'col-span-2' : ''}`} style={{ borderTop: `1px solid ${TILE_RULE}` }}>
      <div className="flex items-center gap-1.5">
        <Icon aria-hidden className="w-3.5 h-3.5 flex-shrink-0" style={{ color: accent.text }} />
        <p className={`${labelCls} truncate`}>{label}</p>
      </div>
      {body}
    </div>
  );

  const shortCells: Array<[string, LucideIcon, string, React.ReactNode]> = [
    ['date', Calendar, 'Date & Time', (
      <div key="v">
        <p className={valueCls}>{formatDayShort(event.event_date) || 'TBA'}</p>
        {timeLabel && <p className={longCls}>{timeLabel}</p>}
      </div>
    )],
  ];
  if (priceText) shortCells.push(['entry', DollarSign, 'Entry', <p key="v" className={valueCls}>{priceText}</p>]);
  if (categories.length > 0) {
    shortCells.push(['type', Tag, categories.map(c => c.primary).join(', '), (
      <p key="v" className={valueCls}>{categories.map(c => c.secondary).filter(Boolean).join(', ') || '—'}</p>
    )]);
  }
  if (vibes.length > 0) shortCells.push(['vibes', Sparkles, 'Vibes', <p key="v" className={valueCls}>{joinList(event.event_vibe, '|')}</p>]);
  if (genres.length > 0) shortCells.push(['music', Music, 'Music', <p key="v" className={valueCls}>{joinList(event.music_genre, ',')}</p>]);
  if (artists.length > 0) shortCells.push(['artists', Mic, 'Artists', <p key="v" className={valueCls}>{joinList(event.artist, /[|,]/)}</p>]);
  if (attrs.length > 0) shortCells.push(['good', Star, 'Good to know', <p key="v" className={valueCls}>{attrs.map(a => prettyTag(a.label)).join(' · ')}</p>]);

  const roundBtn = 'w-10 h-10 rounded-full flex items-center justify-center transition-all active:scale-90 flex-shrink-0';
  const roundStyle = { background: 'var(--wmv-action-bg)', boxShadow: '0 2px 8px var(--wmv-shadow)' } as const;
  const heroBtn = {
    width: 38, height: 38, borderRadius: '50%', background: 'rgba(10,10,20,0.55)', border: '1px solid rgba(255,255,255,0.16)',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer', padding: 0,
  } as const;

  return (
    <>
      {/* full-bleed backdrop so the gutters either side of the phone column match the page */}
      <div className="fixed inset-0" style={{ background: T.bg }} />

      <main
        data-wmv-surface="event_page"
        data-wmv-event-id={viewedId ?? undefined}
        data-wmv-venue-id={event.venue_id ?? undefined}
        data-wmv-place-id={event.place_id ?? undefined}
        data-wmv-venue-name={venueName}
        className="fixed inset-0 overflow-hidden font-inter antialiased"
        style={{ width: '100%', maxWidth: 430, margin: '0 auto', background: T.bg, color: T.ink }}
      >
        <div
          className="absolute inset-0 overflow-y-auto overflow-x-hidden scrollbar-thin"
          style={{ WebkitOverflowScrolling: 'touch', overscrollBehavior: 'contain' }}
        >
          <div style={{ paddingBottom: 96 }}>

            {/* ── TOP IMAGE — full and uncropped; tap to open it ───────────── */}
            <div
              style={{
                position: 'relative', overflow: 'hidden', minHeight: 120,
                background: `linear-gradient(135deg, ${T.surfaceAlt}, ${T.bg})`,
                // The card's one line of category colour, across the top edge.
                borderTop: `3px solid ${accent.edge}`,
              }}
            >
              <div
                onClick={heroUrl ? () => setLightbox({ url: heroUrl, isVideo: heroIsVideo }) : undefined}
                style={{ cursor: heroUrl ? 'zoom-in' : 'default' }}
              >
                {/* No picture: the placeholder artwork, never an empty block. */}
                <EventMedia
                  src={heroUrl || PLACEHOLDER_IMAGE}
                  mediaType={event.media_type_1}
                  poster={siblingImage}
                  alt={event.event_name || 'Event'}
                  sizes="(max-width: 430px) 100vw, 430px"
                  width={860}
                  height={1075}
                  priority
                  videoAutoPlay
                  style={{ width: '100%', height: 'auto', display: 'block', objectFit: 'contain' }}
                />
              </div>

              {/* Scanner: a beam in the category colour passes down the image
                  twice as the page opens, the way the listing was read. */}
              <div aria-hidden className="wmv-scan-beam" style={{ ['--wmv-scan-rgb' as string]: accent.rgb.join(',') }} />

              {/* light top scrim so the circle buttons stay legible */}
              <div
                style={{
                  position: 'absolute', top: 0, left: 0, right: 0, height: 96, pointerEvents: 'none',
                  background: 'linear-gradient(180deg, rgba(10,10,20,0.5) 0%, transparent 100%)',
                }}
              />

              {/* back / save / share */}
              <div style={{ position: 'absolute', top: 14, left: 14, right: 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', zIndex: 3 }}>
                <button onClick={() => goBack(router, `/${city}`)} aria-label="Back" className="backdrop-blur-md active:scale-90 transition-transform" style={heroBtn}>
                  <ArrowLeft className="w-[17px] h-[17px]" style={{ color: '#f5f2ed' }} />
                </button>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button onClick={toggleSaved} aria-label="Save" aria-pressed={saved} className="backdrop-blur-md active:scale-90 transition-transform" style={heroBtn}>
                    <Bookmark className="w-4 h-4" style={{ color: saved ? T.accent : '#f5f2ed' }} fill={saved ? T.accent : 'transparent'} />
                  </button>
                  {heroUrl && (
                    <button onClick={() => setLightbox({ url: heroUrl, isVideo: heroIsVideo })} aria-label="Expand" className="backdrop-blur-md active:scale-90 transition-transform" style={heroBtn}>
                      <Maximize2 className="w-4 h-4" style={{ color: '#f5f2ed' }} />
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* ── HEADER — the expanded card's header ──────────────────────── */}
            <div className="wmv-rise px-4 pt-4 pb-2">
              <h1 className="font-inter font-semibold uppercase text-[21px] leading-tight tracking-[-0.01em] text-pale" style={{ margin: 0 }}>
                {event.event_name}
              </h1>
              <div className="flex items-center gap-2 flex-wrap mt-1.5">
                {isLive && (
                  <span className={`${H4_CHIP} inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full whitespace-nowrap`} style={{ background: T.live, color: '#fff' }}>
                    <span className="animate-pulse" style={{ width: 5, height: 5, borderRadius: '50%', background: '#fff' }} />
                    On now
                  </span>
                )}
                {accentCategory && (
                  <span
                    className={`${H4_CHIP} px-2.5 py-1 rounded-full whitespace-nowrap`}
                    style={{ background: accent.soft, color: accent.text, border: `1px solid ${accent.border}` }}
                  >
                    {getShortDisplayName(accentCategory)}
                  </span>
                )}
              </div>
            </div>

            {/* Venue name, then rating and area — the card's type and icons. */}
            <div className="wmv-rise px-4 pb-2" style={{ animationDelay: '60ms' }}>
              <div className="flex items-center gap-2">
                <Building2 aria-hidden className="w-3.5 h-3.5 flex-shrink-0" style={{ color: accent.text }} />
                <p className="min-w-0 truncate text-[15px] font-inter font-[550] text-pale" style={{ margin: 0 }}>{venueName}</p>
              </div>
              <div className="flex items-center gap-1 mt-1 min-w-0 text-[12px] text-silver">
                {event.venue_rating > 0 && (
                  <>
                    <Star className="w-3.5 h-3.5 flex-shrink-0 text-silver fill-silver" />
                    <span className="text-[13px] font-bold tabular-nums text-silver">{event.venue_rating.toFixed(1)}</span>
                    {event.venue_rating_count > 0 && (
                      <span className="text-[11px] tabular-nums text-silver-dim">({event.venue_rating_count.toLocaleString()})</span>
                    )}
                    {event.venue_area && <span className="mx-1.5 text-silver-dim" style={{ opacity: 0.5 }}>|</span>}
                  </>
                )}
                {event.venue_area && (
                  <>
                    <Navigation2 aria-hidden className="w-3.5 h-3.5 flex-shrink-0" style={{ color: accent.text }} />
                    <span className="truncate min-w-0">{shortenLocation(event.venue_area)}</span>
                  </>
                )}
              </div>
            </div>

            <div className="wmv-rise px-4" style={{ animationDelay: '120ms' }}>
              {/* Date — the card's ruled date item, selected. */}
              {datePart && (
                <div className="pb-4 pt-1 flex">
                  <div
                    className="flex flex-col items-start min-w-[64px] pt-2 pb-2 whitespace-nowrap"
                    style={{
                      borderTop: `1px solid ${accent.text}`, boxShadow: `inset 0 1px 0 ${accent.text}`,
                      borderBottom: `1px solid ${TILE_RULE}`, background: 'var(--wmv-action-bg)', paddingLeft: 10, paddingRight: 10,
                    }}
                  >
                    {dayPart && <span className={H4_LABEL} style={{ color: accent.text }}>{dayPart}</span>}
                    <span className="font-inter font-[550] text-[14px] leading-tight mt-0.5 text-pale">{datePart}</span>
                  </div>
                </div>
              )}

              {/* Both pictures side by side, as on the card, when there are two. */}
              {hasSecondMedia && (
                <div className="mb-3">
                  <div className="flex gap-1.5 rounded-2xl overflow-hidden" style={{ border: `1px solid ${TILE_RULE}` }}>
                    {[event.media_url_1, event.media_url_2].map((url, i) => {
                      const type = i === 0 ? event.media_type_1 : event.media_type_2;
                      const vid = type?.toUpperCase() === 'VIDEO' || isVidUrl(url);
                      return (
                        <div key={url} className="relative flex-1 min-w-0 cursor-pointer" onClick={() => setLightbox({ url, isVideo: vid })}>
                          <EventMedia
                            src={url}
                            mediaType={type}
                            poster={siblingImage}
                            alt={`${venueName} ${i + 1}`}
                            sizes="(max-width: 430px) 50vw, 215px"
                            width={640}
                            height={800}
                            lazyVideo
                            style={{ width: '100%', height: 'auto', display: 'block' }}
                          />
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Detail grid — ruled cells, two columns for short facts; offers,
                  notes and the source run full width. */}
              <div className="grid grid-cols-2 gap-x-4" style={{ borderBottom: `1px solid ${TILE_RULE}` }}>
                {shortCells.map(([key, Icon, label, body], idx) =>
                  cell(key, Icon, label, body, shortCells.length % 2 === 1 && idx === shortCells.length - 1))}

                {deals.length > 0 ? cell('offers', Gift, 'Offers', (
                  <div className="mt-1 space-y-2">
                    {deals.map((deal: { type: string; timing?: string | null; description: string }, idx: number) => (
                      <div key={idx}>
                        <p className="flex items-baseline gap-2 flex-wrap">
                          <span className={`${H4_LABEL} text-pale`}>{DEAL_LABELS[deal.type] ?? DEAL_LABELS.special_offer}</span>
                          {deal.timing && <span className="text-[11px] text-silver-dim">{deal.timing}</span>}
                        </p>
                        <p className={longCls}>{deal.description}</p>
                      </div>
                    ))}
                  </div>
                ), true) : offerText ? cell('offers', Gift, 'Offers', <p className={longCls}>{offerText}</p>, true) : null}

                {event.analysis_notes && cell('details', FileText, 'Details', (
                  <>
                    <p
                      className={longCls}
                      style={{
                        display: '-webkit-box', WebkitBoxOrient: 'vertical',
                        WebkitLineClamp: detailsOpen ? 'unset' : 3,
                        overflow: detailsOpen ? 'visible' : 'hidden',
                      }}
                    >
                      {event.analysis_notes}
                    </p>
                    {event.analysis_notes.length > 120 && (
                      <button className={`${H4_LABEL} mt-1.5 text-silver`} onClick={() => setDetailsOpen(v => !v)}>
                        {detailsOpen ? 'Show less' : 'Show more'}
                      </button>
                    )}
                  </>
                ), true)}

                {/* Where the listing came from, with the radar. */}
                {cell('source', ScanLine, 'Where this came from', (
                  <div className="flex items-center gap-3 mt-2">
                    {/* mini radar — the wmv-spin / wmv-pulse keyframes in globals.css */}
                    <div style={{ position: 'relative', width: 34, height: 34, flexShrink: 0 }}>
                      <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: `1px solid ${TILE_RULE}` }} />
                      <div style={{ position: 'absolute', inset: 7, borderRadius: '50%', border: `1px solid ${TILE_RULE}` }} />
                      <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', background: `conic-gradient(from 0deg, transparent 75%, ${accent.border} 100%)`, animation: 'wmv-spin 4s linear infinite' }} />
                      <div style={{ position: 'absolute', top: '50%', left: '50%', width: 6, height: 6, margin: '-3px 0 0 -3px', borderRadius: '50%', background: accent.edge, boxShadow: `0 0 8px ${accent.edge}`, animation: 'wmv-pulse 2s infinite' }} />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="font-inter font-[550] text-[14px] leading-snug text-pale">{sourceLine}</p>
                      <p className="text-[12px] leading-relaxed text-silver">
                        {isWebsiteSource ? 'From the ticketing listing' : `Scanned ${mounted ? agoLabel(event.scanned_at) : 'recently'}`}
                        {event.confidence_score ? ` · ${event.confidence_score}% confident on the details` : ''}
                      </p>
                      {!!event.confidence_score && (
                        <div style={{ width: '100%', height: 3, borderRadius: 999, overflow: 'hidden', background: 'var(--wmv-action-bg)', marginTop: 6 }}>
                          <div className="wmv-grow-bar" style={{ height: '100%', borderRadius: 999, background: OK, width: `${Math.min(event.confidence_score, 100)}%` }} />
                        </div>
                      )}
                      {(event.instagram_id || eventSiteUrl) && (
                        <p className="flex items-center gap-4 flex-wrap mt-2">
                          {event.instagram_id && (
                            <a href={`https://www.instagram.com/p/${event.instagram_id}/`} target="_blank" rel="noopener noreferrer" className={`${H4_LABEL} inline-flex items-center gap-1`} style={{ color: IG, textDecoration: 'none' }}>
                              <Instagram className="w-3 h-3" />Original post
                            </a>
                          )}
                          {eventSiteUrl && (
                            <a href={eventSiteUrl} target="_blank" rel="noopener noreferrer" className={`${H4_LABEL} inline-flex items-center gap-1 min-w-0`} style={{ color: LINK, textDecoration: 'none' }}>
                              <Globe className="w-3 h-3 flex-shrink-0" /><span className="truncate">{displayUrl(eventSiteUrl)}</span>
                            </a>
                          )}
                        </p>
                      )}
                    </div>
                  </div>
                ), true)}
              </div>

              {/* ── VENUE DETAILS — as on the card ─────────────────────────── */}
              {(venueCategories.length > 0 || event.venue_address || highlights.length > 0 || atmosphere.length > 0 || hasPhone || venueSiteUrl) && (
                <div className="mt-4">
                  <p className={sectionCls}>Venue Details</p>
                  <div className="space-y-2.5">
                    {venueCategories.length > 0 && (
                      <div className="flex items-center gap-2.5">
                        <Tag className="w-[18px] h-[18px] flex-shrink-0" style={{ color: VENUE_ICON }} />
                        <span className={venueRowCls}>{venueCategories.join(', ')}</span>
                      </div>
                    )}
                    {highlights.length > 0 && (
                      <div className="flex items-center gap-2.5">
                        <Star className="w-[18px] h-[18px] flex-shrink-0" style={{ color: VENUE_ICON }} />
                        <span className={venueRowCls}>{highlights.join(', ')}</span>
                      </div>
                    )}
                    {atmosphere.length > 0 && (
                      <div className="flex items-center gap-2.5">
                        <Sparkles className="w-[18px] h-[18px] flex-shrink-0" style={{ color: VENUE_ICON }} />
                        <span className={venueRowCls}>{atmosphere.join(', ')}</span>
                      </div>
                    )}
                    {hasPhone && (
                      <div className="flex items-center gap-2.5">
                        <Phone className="w-[18px] h-[18px] flex-shrink-0" style={{ color: VENUE_ICON }} />
                        <a href={phoneHref ?? undefined} className={venueRowCls} style={{ textDecoration: 'none' }}>{formatPhone(phoneText)}</a>
                      </div>
                    )}
                    {event.venue_address && (
                      <div className="flex items-start gap-2.5">
                        <MapPin className="w-[18px] h-[18px] flex-shrink-0 mt-0.5" style={{ color: VENUE_ICON }} />
                        <span className={venueRowCls}>{event.venue_address}</span>
                      </div>
                    )}
                    {venueSiteUrl && (
                      <div className="flex items-center gap-2.5">
                        <Globe className="w-[18px] h-[18px] flex-shrink-0" style={{ color: VENUE_ICON }} />
                        <a href={venueSiteUrl} target="_blank" rel="noopener noreferrer" className="text-[13px] font-medium truncate" style={{ color: LINK, textDecoration: 'none' }}>
                          {displayUrl(venueSiteUrl)}
                        </a>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {/* ── MORE TONIGHT / THIS WEEKEND — where to go next ─────────────
                  Picked on the server (src/lib/more-events.ts), so the links
                  are in the HTML: same area first, then the same kind of night. */}
              {more && (
                <div className="mt-6">
                  <p className={sectionCls} style={{ marginBottom: 4 }}>{moreHeading}</p>
                  {more.items.map(renderRow)}
                  <div className="flex flex-wrap gap-2 mt-3">
                    <Link href={more.tonightHref} className={moreLinkCls} style={moreLinkStyle}>
                      Everything on tonight in {more.cityName}
                    </Link>
                    <Link href={more.weekendHref} className={moreLinkCls} style={moreLinkStyle}>
                      This weekend in {more.cityName}
                    </Link>
                  </div>
                </div>
              )}

              {/* ── YOU MAY ALSO LIKE ──────────────────────────────────────── */}
              {alsoLike.length > 0 && (
                <div className="mt-6">
                  <p className={sectionCls} style={{ marginBottom: 4 }}>You may also like</p>
                  {alsoLike.map(renderRow)}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* ── FIXED ACTION BAR — the card's bar ──────────────────────────────
            Round icons on the left, one gold button on the right. The gold
            button falls back Book → Call venue → Directions; whichever is
            primary is removed from the circle row so nothing doubles up. */}
        <div
          className="flex items-center justify-between gap-2"
          style={{
            position: 'absolute', left: 0, right: 0, bottom: 0, zIndex: 20,
            padding: '12px 16px max(12px, env(safe-area-inset-bottom))',
            background: 'var(--wmv-chrome)', borderTop: `1px solid ${TILE_RULE}`,
            backdropFilter: 'blur(12px)', WebkitBackdropFilter: 'blur(12px)',
          }}
        >
          <div className="flex items-center gap-2 min-w-0">
            {event.venue_final_instagram && (
              <button className={roundBtn} style={roundStyle} onClick={openInstagram} aria-label="Instagram">
                <Instagram className="w-[18px] h-[18px]" style={{ color: IG }} />
              </button>
            )}
            {iconOnlyCall && (
              <button className={roundBtn} style={roundStyle} onClick={() => call()} aria-label="Call">
                <Phone className="w-[18px] h-[18px]" style={{ color: 'var(--wmv-green)' }} />
              </button>
            )}
            <button className={roundBtn} style={roundStyle} onClick={share} aria-label="Share">
              <Share2 className="w-[18px] h-[18px]" style={{ color: 'var(--wmv-ink)' }} />
            </button>
            {iconOnlyDirections && (
              <button className={roundBtn} style={roundStyle} onClick={() => openDirections()} aria-label="Directions">
                <Navigation className="w-[18px] h-[18px]" style={{ color: 'var(--wmv-green)' }} />
              </button>
            )}
          </div>
          <button
            onClick={primary.onClick}
            className="flex items-center justify-center gap-2 px-5 h-10 rounded-full text-[13px] font-semibold transition-all active:scale-95 flex-shrink-0 whitespace-nowrap"
            style={{ background: '#f4c430', boxShadow: '0 2px 8px rgba(0, 0, 0, 0.25)', color: '#0b0b0b', border: 'none', cursor: 'pointer' }}
          >
            <primary.Icon className="w-4 h-4" />
            <span>{primary.label}</span>
          </button>
        </div>
      </main>

      {/* ── LIGHTBOX ─────────────────────────────────────────────────────── */}
      {lightbox && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center"
          style={{ background: 'rgba(0,0,0,0.95)' }}
          onClick={() => setLightbox(null)}
        >
          <div style={{ width: '100%', maxWidth: 430, padding: '0 16px' }} onClick={e => e.stopPropagation()}>
            {lightbox.isVideo ? (
              <video
                src={lightbox.url}
                className="w-full max-h-[85vh] rounded-lg"
                controls
                autoPlay
                loop
                playsInline
                poster={videoThumbUrl(lightbox.url, siblingImage)}
              />
            ) : (
              <img src={lightbox.url} alt={event.event_name} className="w-full max-h-[90vh] object-contain rounded-lg" style={{ touchAction: 'pinch-zoom' }} />
            )}
          </div>
        </div>
      )}
    </>
  );
}
