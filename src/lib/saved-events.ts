/**
 * Events the visitor has saved. Kept in this browser (localStorage) until
 * accounts carry them; shared by the heart on home cards and Save on the event
 * page, so saving in one place shows in the other and survives a refresh.
 */
const KEY = 'wmv_saved_events';
const CHANGED = 'wmv:saved-events';

export function readSavedEvents(): Set<string> {
  if (typeof window === 'undefined') return new Set();
  try {
    const raw: unknown = JSON.parse(window.localStorage.getItem(KEY) || '[]');
    return new Set(Array.isArray(raw) ? raw.map((id) => String(id)) : []);
  } catch {
    return new Set();
  }
}

/** Save or remove one event. Returns true when it is now saved. */
export function toggleSavedEvent(eventId: string | number): boolean {
  const id = String(eventId);
  const saved = readSavedEvents();
  const nowSaved = !saved.has(id);
  if (nowSaved) saved.add(id);
  else saved.delete(id);
  try {
    window.localStorage.setItem(KEY, JSON.stringify(Array.from(saved)));
    window.dispatchEvent(new Event(CHANGED));
  } catch {
    // Storage blocked: the heart still toggles for this visit.
  }
  return nowSaved;
}

/** Call `listener` whenever the saved list changes, in this tab or another. */
export function onSavedEventsChange(listener: () => void): () => void {
  window.addEventListener(CHANGED, listener);
  window.addEventListener('storage', listener);
  return () => {
    window.removeEventListener(CHANGED, listener);
    window.removeEventListener('storage', listener);
  };
}
