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
import { ALL_CITIES, getCityConfig } from '@/config/cities.config';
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

function MarketingFooter() {
  const cities = ALL_CITIES as readonly string[];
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
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', marginBottom: 20 }}>
        {cities.map((slug) => {
          const cfg = getCityConfig(slug);
          return (
            <Link key={slug} href={`/${slug}`} style={{ color: T.inkMuted, fontSize: 12, textDecoration: 'none' }}>
              Tonight in {cfg.displayName}
            </Link>
          );
        })}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px', marginBottom: 20 }}>
        {VIBES_DATA.map((v) => (
          <Link
            key={v.id}
            href={`/${cities[0]}/vibe/${v.id}`}
            style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}
          >
            {v.label}
          </Link>
        ))}
      </div>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 16px' }}>
        <Link href="/blog" style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}>
          Guides
        </Link>
        <Link href="/about" style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}>
          About
        </Link>
        <Link href="/how-it-works" style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}>
          How it works
        </Link>
        <Link href="/faq" style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}>
          FAQ
        </Link>
        <Link href="/list-your-venue" style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}>
          List your venue
        </Link>
        <Link href="/privacy" style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}>
          Privacy
        </Link>
        <Link href="/data-deletion" style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}>
          Data deletion
        </Link>
        <Link href="/terms" style={{ color: T.inkFaint, fontSize: 12, textDecoration: 'none' }}>
          Terms
        </Link>
      </div>
    </footer>
  );
}
