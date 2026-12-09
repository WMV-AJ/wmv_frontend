// ── MARKETING SHELL (server component) ───────────────────────────────
// Shared scaffold for the marketing/SEO pages (/how-it-works, /faq,
// /list-your-venue). Keeps the phone-frame mobile-first aesthetic the rest
// of the app uses: a max-430px content column centered on the dark backdrop,
// with a subtle frame border on wide screens, plus a footer whose internal
// links double as crawlable SEO pathways into the money pages.
//
// This is intentionally a SERVER component (no 'use client') so pages built
// on it can export generateMetadata and render static HTML for crawlers.
// Interactive bits (CTA clicks with analytics) live in small client islands
// (see CtaButton.tsx / FaqAccordion).
import Link from 'next/link';
import { T, displayFont, bodyFont, FRAME_MAX_WIDTH } from '@/lib/theme/tokens';
import { VIBES_DATA } from '@/config/vibes-data';
import { getActiveCities } from '@/lib/server-data';
import { DEFAULT_CITY } from '@/config/cities.config';
import ThemeToggle from '@/components/navigation/ThemeToggle';

export default function MarketingShell({ children }: { children: React.ReactNode }) {
  return (
    // The app's globals lock html/body to the viewport (overflow: hidden), so
    // this shell owns its scrolling: fixed full-viewport container with its
    // own overflow — without this the marketing pages simply don't scroll.
    <div
      style={{
        position: 'fixed',
        inset: 0,
        overflowY: 'auto',
        WebkitOverflowScrolling: 'touch',
        overscrollBehavior: 'contain',
        background: T.bg,
        display: 'flex',
        justifyContent: 'center',
        alignItems: 'flex-start',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: FRAME_MAX_WIDTH,
          minHeight: '100dvh',
          background: T.bg,
          borderLeft: `1px solid ${T.lineFaint}`,
          borderRight: `1px solid ${T.lineFaint}`,
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        {/* Masthead (server-rendered; no auth widget on marketing pages — the
            theme toggle is the one client island) */}
        <header
          style={{
            padding: '14px 18px 12px',
            borderBottom: `1px solid ${T.line}`,
            display: 'flex',
            alignItems: 'center',
            gap: 10,
          }}
        >
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/wmv-logo.gif"
              alt="Where's My Vibe"
              width={28}
              height={28}
              style={{ objectFit: 'cover', borderRadius: '50%', flexShrink: 0 }}
            />
            <span
              style={{
                fontFamily: displayFont,
                fontWeight: 700,
                fontSize: 14,
                color: T.ink,
                letterSpacing: '-0.01em',
                lineHeight: 1,
              }}
            >
              Where&rsquo;s My Vibe
            </span>
          </Link>
          <div style={{ marginLeft: 'auto' }}>
            <ThemeToggle />
          </div>
        </header>

        <main style={{ flex: 1 }}>{children}</main>

        <MarketingFooter />
      </div>
    </div>
  );
}

/** Footer links get a 44px row so each is a full tap target (Arpit's pick 4, 9 Dec). */
const FOOTER_LINK: React.CSSProperties = { display: 'inline-flex', alignItems: 'center', minHeight: 44, fontSize: 12, textDecoration: 'none' };

async function MarketingFooter() {
  // Live registry, so Mumbai, Delhi and every new city appear (the static config knows only two).
  const cities = await getActiveCities();
  return (
    <footer style={{ borderTop: `1px solid ${T.line}`, padding: '24px 18px 32px', marginTop: 40 }}>
      <div
        style={{
          fontFamily: bodyFont,
          fontSize: 10,
          letterSpacing: '0.14em',
          textTransform: 'uppercase',
          color: T.inkFaint,
          marginBottom: 12,
        }}
      >
        Explore
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 16px', marginBottom: 20 }}>
        {cities.map(({ slug, displayName }) => (
          <Link key={slug} href={`/${slug}`} style={{ ...FOOTER_LINK, color: T.inkMuted }}>
            Tonight in {displayName}
          </Link>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 16px', marginBottom: 20 }}>
        {VIBES_DATA.map((v) => (
          <Link
            key={v.id}
            href={`/${cities[0]?.slug ?? DEFAULT_CITY}/vibe/${v.id}`}
            style={{ ...FOOTER_LINK, color: T.inkFaint }}
          >
            {v.label}
          </Link>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0 16px' }}>
        <Link href="/about" style={{ ...FOOTER_LINK, color: T.inkFaint }}>
          About
        </Link>
        <Link href="/how-it-works" style={{ ...FOOTER_LINK, color: T.inkFaint }}>
          How it works
        </Link>
        <Link href="/faq" style={{ ...FOOTER_LINK, color: T.inkFaint }}>
          FAQ
        </Link>
        <Link href="/list-your-venue" style={{ ...FOOTER_LINK, color: T.inkFaint }}>
          List your venue
        </Link>
        <Link href="/privacy" style={{ ...FOOTER_LINK, color: T.inkFaint }}>
          Privacy
        </Link>
        <Link href="/data-deletion" style={{ ...FOOTER_LINK, color: T.inkFaint }}>
          Data deletion
        </Link>
        <Link href="/terms" style={{ ...FOOTER_LINK, color: T.inkFaint }}>
          Terms
        </Link>
      </div>
    </footer>
  );
}
