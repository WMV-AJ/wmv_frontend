'use client';

import { useEffect, useRef } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { useAuth } from '@/contexts/AuthContext';
import { initAnalytics, setUserId, trackEvent, trackOutbound, trackPageView, type OutboundContext } from './track';

// Module-level — survives component remounts so login_completed fires exactly once
// per user transition per JS bundle lifetime (not per component mount).
let _syncedUserId: string | null = null;

/**
 * Wires analytics into the app:
 *   - inits anonymous_id / session_id / UTM capture on mount
 *   - fires page_view on every pathname / search-param change
 *   - syncs user_id from AuthContext, fires login_completed / logout transitions
 *
 * Must live inside <AuthProvider> so useAuth() resolves. Renders nothing:
 * it sits beside the page tree in its own Suspense, because useSearchParams()
 * would otherwise force every prerendered page to render in the browser only.
 */
export default function AnalyticsProvider(): null {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const { user, loading } = useAuth();
  const initRanRef = useRef(false);

  useEffect(() => {
    if (initRanRef.current) return;
    initRanRef.current = true;
    initAnalytics();
  }, []);

  // Links that leave the site, anywhere on it. Buttons that open a link in
  // code report their own taps; this catches plain <a> links. The nearest
  // element with data-wmv-event-* attributes says which event it was about.
  useEffect(() => {
    const onClick = (e: MouseEvent) => {
      const a = (e.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!a || a.dataset.track === 'off') return;
      const href = a.getAttribute('href') || '';
      const external = /^(tel|mailto):/i.test(href) || (/^https?:/i.test(a.href) && a.host !== window.location.host);
      if (!external) return;
      trackOutbound(/^(tel|mailto):/i.test(href) ? href : a.href, outboundContextFor(a));
    };
    document.addEventListener('click', onClick, { capture: true });
    return () => document.removeEventListener('click', onClick, { capture: true });
  }, []);

  // page_view on route change. searchParams in deps so ?utm=... transitions count.
  useEffect(() => {
    if (!pathname) return;
    trackPageView(pathname, typeof document !== 'undefined' ? document.title : undefined);
  }, [pathname, searchParams]);

  // Sync user_id and fire login/logout events on transitions.
  useEffect(() => {
    if (loading) return;
    const newId = user?.id ?? null;
    const oldId = _syncedUserId;
    if (newId === oldId) return;

    _syncedUserId = newId;
    setUserId(newId);

    if (oldId === null && newId !== null) {
      // Only Google OAuth is supported right now; if more providers are added,
      // expose `provider` on the AuthUser shape and read it here.
      trackEvent('login_completed', { provider: 'google', user_id: newId });
    } else if (oldId !== null && newId === null) {
      trackEvent('logout', { user_id: oldId });
    }
  }, [user, loading]);

  return null;
}

/** Event fields from the nearest data-wmv-event-* attributes around a link. */
function outboundContextFor(el: Element): OutboundContext {
  const holder = el.closest('[data-wmv-event-id],[data-wmv-event-key],[data-wmv-surface]') as HTMLElement | null;
  const d = holder?.dataset ?? {};
  return {
    event_id: d.wmvEventId,
    event_key: d.wmvEventKey,
    venue_id: d.wmvVenueId,
    place_id: d.wmvPlaceId,
    venue_name: d.wmvVenueName,
    surface: d.wmvSurface,
    control: (el as HTMLElement).dataset.wmvControl ?? 'link',
  };
}
