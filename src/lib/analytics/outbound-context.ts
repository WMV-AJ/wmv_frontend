import { eventKeyFromPath } from './track';

/** The event key in an event page path such as /mumbai/event/antisocial-3-jan-2027-1. */
export function eventKeyFromHref(href: string | null | undefined): string | undefined {
  return eventKeyFromPath(href ?? undefined) ?? undefined;
}
