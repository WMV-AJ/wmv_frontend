'use client';

// Headline block for the city home (copy: marketing/strategy/
// HOMEPAGE_CONTENT_PLAN.md §1): "{City}'s Instagram stories, finally on a
// map.", what WMV does in one line, today's counts, and the ways in — the
// map, the list, and the WhatsApp bot. (Where the listings come from lives in the
// "idea" section, HomeSignal.)

import { List, Map as MapIcon, MessageCircle } from 'lucide-react';
import { T } from '@/lib/theme/tokens';
import { H4_LABEL } from '@/components/shared/card-style';
import { HF } from './home-fonts';
import { BTN_PRIMARY, BTN_SECONDARY, BTN_SECONDARY_STYLE } from './HomeParts';

// Placeholder until the bot is live: the button renders only when this is
// set. NEXT_PUBLIC_ vars are inlined at build time, so production needs it in
// the build environment (GitHub Actions), not just on the server.
const WHATSAPP_BOT_URL = (process.env.NEXT_PUBLIC_WHATSAPP_BOT_URL ?? '').trim();

export default function HomeHero({ cityName, dateLabel, todayCount, liveCount, venueCount, loading, onMap, onList, onWhatsApp }: {
  cityName: string;
  /** Venues in the city's upcoming data — shown rounded down ("110+"). */
  venueCount: number;
  /** e.g. "Saturday 26 Sept" — in the city's calendar. */
  dateLabel: string;
  todayCount: number;
  liveCount: number;
  loading: boolean;
  onMap: () => void;
  onList: () => void;
  onWhatsApp: () => void;
}) {
  return (
    <section className="relative px-[18px] pt-5" aria-labelledby="home-hero-title">
      <div className={`${H4_LABEL} inline-flex items-center gap-1.5`} style={{ color: T.live }}>
        <span className="w-1.5 h-1.5 rounded-full inline-block" style={{ background: T.live, animation: 'wmv-pulse 1.5s infinite' }} />
        <span className="whitespace-nowrap" style={cityName.length > 7 ? { letterSpacing: '0.04em' } : undefined}>{cityName} · Updated daily</span>
        <span className="text-silver-dim">· {dateLabel}</span>
      </div>

      <h1 id="home-hero-title" className={`${HF.hero} text-pale mt-3.5`}>
        <span style={{ color: T.accentInk }}>{cityName}&rsquo;s</span> Instagram stories,<br /><em className="italic text-silver">finally on a map.</em>
      </h1>

      <p className="text-[15px] leading-relaxed text-silver mt-4">
        Venues post their nights to Instagram and it gets buried. We read what
        {loading || venueCount < 10
          ? ' every venue '
          : <> <span className="text-pale tabular-nums">{Math.floor(venueCount / 10) * 10}+</span> venues </>}
        post every day and put it all on one map, sorted by vibe. <span className="text-pale">Free. No app.</span>
      </p>

      <p className={`${H4_LABEL} text-silver-dim mt-3`}>
        {loading
          ? 'Scanning every venue’s stories…'
          : <><span className="text-pale tabular-nums">{todayCount}</span> events today · <span className="text-pale tabular-nums">{liveCount}</span> live now</>}
      </p>

      <div className="grid grid-cols-2 gap-2 mt-5">
        <button type="button" onClick={onMap} className={`${BTN_PRIMARY} px-3`} data-cta="map">
          <MapIcon className="w-4 h-4" />
          See tonight&rsquo;s map
        </button>
        <button type="button" onClick={onList} className={`${BTN_SECONDARY} px-3`} style={BTN_SECONDARY_STYLE} data-cta="list">
          <List className="w-4 h-4" />
          Browse the list
        </button>
        {WHATSAPP_BOT_URL && (
          <a
            href={WHATSAPP_BOT_URL}
            target="_blank"
            rel="noopener noreferrer"
            onClick={onWhatsApp}
            className={`${BTN_SECONDARY} col-span-2`}
            style={BTN_SECONDARY_STYLE}
            data-cta="whatsapp"
          >
            <MessageCircle className="w-4 h-4" style={{ color: '#25D366' }} />
            WhatsApp bot
          </a>
        )}
      </div>
    </section>
  );
}
