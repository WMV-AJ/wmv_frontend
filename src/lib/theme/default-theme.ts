// The theme switch, in a plain module so server components read real values
// (a constant imported from a 'use client' module arrives as a client reference).

export type ThemeName = 'light' | 'dark';

/** Light mode is built but switched off for now: while false the site is
 *  always dark, saved choices are ignored and ThemeToggle renders nothing.
 *  Flip to true (and set DEFAULT_THEME) to bring the switch back. */
export const THEME_SWITCHING_ENABLED = false;

/** NEXT_PUBLIC_WMV_PREVIEW_THEME=light at build time renders a local build in
 *  light for review shots. It is never set for production builds, which stay dark. */
export const DEFAULT_THEME: ThemeName = process.env.NEXT_PUBLIC_WMV_PREVIEW_THEME === 'light' ? 'light' : 'dark';

export const STORAGE_KEY = 'wmv_theme';

/** Runs in <head> before first paint; sets `.dark` and data-theme on <html>. */
export const THEME_BOOT_SCRIPT = `(function(){try{var t=${THEME_SWITCHING_ENABLED ? `localStorage.getItem('${STORAGE_KEY}')` : 'null'};var d=t?t==='dark':${DEFAULT_THEME === 'dark'};var r=document.documentElement;r.classList.toggle('dark',d);r.dataset.theme=d?'dark':'light';}catch(e){}})();`;
