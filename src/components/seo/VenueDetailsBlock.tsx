// Venue name, rating and details for the venue page, with the icons the live
// list card (rating, area) and event page ("Venue details") use. Server-safe.
import type { ReactNode } from 'react';
import Link from 'next/link';
import { Globe, Instagram, MapPin, Navigation, Phone, Sparkles, Star, Tag } from 'lucide-react';
import { formatPhone, toPhoneHref, toSafeUrl, displayUrl } from '@/lib/safe-url';

const VENUE_ICON = 'rgba(156, 163, 175, 0.7)';
const LINK = 'color-mix(in srgb, #60a5fa, #000 var(--wmv-accent-darken, 0%))';
const ROW = 'text-[13px] leading-relaxed text-silver';
const SECTION = 'text-[11px] uppercase font-extrabold tracking-[0.18em] mb-3 text-pale';
const BUTTON = 'inline-flex items-center gap-1.5 h-11 px-4 rounded-full text-[13px] font-semibold text-pale';
const BUTTON_STYLE = { background: 'var(--wmv-action-bg)', textDecoration: 'none' } as const;

/** "[{"Cozy":true}]" or '["Bar"]' or plain text → list of labels. */
function keyedList(value: unknown): string[] {
  if (typeof value !== 'string' || !value.trim() || value === 'None') return [];
  try {
    const parsed: unknown = JSON.parse(value);
    if (Array.isArray(parsed)) {
      return parsed
        .map((item) => (typeof item === 'string' ? item : item && typeof item === 'object' ? Object.keys(item)[0] : ''))
        .filter((label): label is string => !!label);
    }
  } catch { /* plain text */ }
  return [value];
}

interface Raw {
  venue_rating?: unknown;
  venue_rating_count?: unknown;
  venue_category?: unknown;
  venue_highlights?: unknown;
  venue_atmosphere?: unknown;
  venue_phone?: unknown;
  venue_website?: unknown;
}

interface Props {
  heading: string;
  city: string;
  area: string | null;
  areaHref: string | null;
  address: string | null;
  instagram: string | null;
  mapUrl: string | null;
  /** Any event record at the venue; the venue fields are the same on each. */
  raw: Raw | null;
}

function Row({ icon, children, top = false }: { icon: ReactNode; children: ReactNode; top?: boolean }): ReactNode {
  return <div className={`flex ${top ? 'items-start' : 'items-center'} gap-2.5`}>{icon}{children}</div>;
}

export default function VenueDetailsBlock({ heading, area, areaHref, address, instagram, mapUrl, raw }: Props): ReactNode {
  const rating = Number(raw?.venue_rating);
  const ratingCount = Number(raw?.venue_rating_count);
  const categories = keyedList(raw?.venue_category);
  const highlights = keyedList(raw?.venue_highlights);
  const atmosphere = keyedList(raw?.venue_atmosphere);
  const phoneHref = toPhoneHref(raw?.venue_phone);
  const site = toSafeUrl(raw?.venue_website);
  const icon = (Icon: typeof Tag, top = false): ReactNode => (
    <Icon aria-hidden className={`w-[18px] h-[18px] flex-shrink-0${top ? ' mt-0.5' : ''}`} style={{ color: VENUE_ICON }} />
  );

  return (
    <header className="px-4 pt-4 pb-2">
      <h1 className="font-inter font-semibold uppercase text-[21px] leading-tight tracking-[-0.01em] text-pale" style={{ margin: 0 }}>{heading}</h1>
      {(rating > 0 || area) && (
        <p className="flex items-center gap-2 mt-1.5 text-[13px] text-silver" style={{ margin: '6px 0 0' }}>
          {rating > 0 && (
            <span className="inline-flex items-center gap-1">
              <Star aria-hidden className="w-3.5 h-3.5" style={{ color: 'var(--wmv-ink-muted)' }} fill="currentColor" />
              <span className="font-semibold text-pale">{rating.toFixed(1)}</span>
              {ratingCount > 0 && <span className="text-silver-dim">({ratingCount.toLocaleString('en-GB')})</span>}
            </span>
          )}
          {rating > 0 && area && <span aria-hidden className="text-silver-dim">|</span>}
          {area && (
            <span className="inline-flex items-center gap-1 min-w-0">
              <Navigation aria-hidden className="w-3.5 h-3.5 flex-shrink-0" style={{ color: 'var(--wmv-ink-muted)' }} />
              {areaHref ? <Link href={areaHref} style={{ color: 'inherit', textDecoration: 'none' }}>{area}</Link> : area}
            </span>
          )}
        </p>
      )}
      {(phoneHref || mapUrl || site) && (
        // Call, Directions and Website as labelled buttons (Arpit's pick 11, 9 Dec, after Meta IRL).
        <div className="flex flex-wrap gap-2 mt-3">
          {phoneHref && <a href={phoneHref} className={BUTTON} style={BUTTON_STYLE}><Phone aria-hidden className="w-4 h-4" />Call</a>}
          {mapUrl && <a href={mapUrl} target="_blank" rel="noopener noreferrer" className={BUTTON} style={BUTTON_STYLE}><Navigation aria-hidden className="w-4 h-4" />Directions</a>}
          {site && <a href={site} target="_blank" rel="noopener noreferrer" className={BUTTON} style={BUTTON_STYLE}><Globe aria-hidden className="w-4 h-4" />Website</a>}
        </div>
      )}
      <div className="mt-4">
        <p className={SECTION}>Venue details</p>
        <div className="space-y-2.5">
          {categories.length > 0 && <Row icon={icon(Tag)}><span className={ROW}>{categories.join(', ')}</span></Row>}
          {highlights.length > 0 && <Row icon={icon(Star)}><span className={ROW}>{highlights.join(', ')}</span></Row>}
          {atmosphere.length > 0 && <Row icon={icon(Sparkles)}><span className={ROW}>{atmosphere.join(', ')}</span></Row>}
          {phoneHref && <Row icon={icon(Phone)}><a href={phoneHref} className={ROW} style={{ textDecoration: 'none' }}>{formatPhone(raw?.venue_phone)}</a></Row>}
          {address && <Row icon={icon(MapPin, true)} top><span className={ROW}>{address}</span></Row>}
          {mapUrl && (
            <Row icon={icon(Navigation)}>
              <a href={mapUrl} target="_blank" rel="noopener noreferrer" className="text-[13px] font-medium" style={{ color: LINK, textDecoration: 'none' }}>Directions</a>
            </Row>
          )}
          {instagram && (
            <Row icon={icon(Instagram)}>
              <a href={`https://www.instagram.com/${instagram}/`} target="_blank" rel="noopener noreferrer" className="text-[13px] font-medium" style={{ color: LINK, textDecoration: 'none' }}>@{instagram}</a>
            </Row>
          )}
          {site && (
            <Row icon={icon(Globe)}>
              <a href={site} target="_blank" rel="noopener noreferrer" className="text-[13px] font-medium truncate" style={{ color: LINK, textDecoration: 'none' }}>{displayUrl(site)}</a>
            </Row>
          )}
        </div>
      </div>
    </header>
  );
}
