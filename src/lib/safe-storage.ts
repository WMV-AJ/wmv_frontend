/**
 * Browser storage that never throws.
 *
 * Some in-app browsers (and Safari with storage blocked) throw a
 * SecurityError on merely reading `window.localStorage`, not only on
 * getItem. An uncaught throw there stopped the page. These helpers treat
 * blocked storage as empty: reads return null, writes do nothing.
 */
type Area = 'local' | 'session';

function area(which: Area): Storage | null {
  if (typeof window === 'undefined') return null;
  try {
    return which === 'local' ? window.localStorage : window.sessionStorage;
  } catch {
    return null;
  }
}

export function storageGet(which: Area, key: string): string | null {
  try {
    return area(which)?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

/** Returns false when the value could not be stored. */
export function storageSet(which: Area, key: string, value: string): boolean {
  try {
    const store = area(which);
    if (!store) return false;
    store.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function storageRemove(which: Area, key: string): void {
  try {
    area(which)?.removeItem(key);
  } catch {
    /* blocked: nothing to remove */
  }
}
