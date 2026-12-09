// Server wrapper for the LEGACY short event URL (/{city}/{eventId}).
// Near-duplicate of /{city}/event/{eventId} — rather than merging the two
// 1.1k-line clients, this wrapper canonicalizes to the /event/ variant so
// the twins never compete in search.
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import { findEvent, getCityDisplayName, getEventById } from '@/lib/server-data';
import { eventPath } from '@/lib/event-link';

interface Props {
  params: Promise<{ city: string; eventId: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, eventId } = await params;
  const [event, cityName] = await Promise.all([
    getEventById(city, eventId),
    getCityDisplayName(city),
  ]);

  const eventName = event?.event_name || event?.venue_name || 'Event';
  return {
    title: `${eventName} — ${cityName} | Where's My Vibe`,
    // The /event/ route is the canonical home for event pages.
    alternates: { canonical: eventPath(city, event) ?? `/${city}/event/${eventId}` },
    robots: { index: false, follow: true },
  };
}

export default async function LegacyEventPage({ params }: Props) {
  // Event ids are numbers. Anything else here is a mistyped address
  // (/dubai/serach), which used to render as "Event not found" with a 200.
  const { city, eventId } = await params;
  if (!/^\d+$/.test(eventId)) notFound();
  // A number that is not an event is a 404 too, not a 200 "Event not found"
  // screen; a real one goes to the one event page (/city/event/id) so the two
  // near-identical pages stop existing side by side.
  const found = await findEvent(city, eventId);
  if (found.status === 'unknown') notFound();
  // No longer listed: the city's map, as on the event page itself. A daily
  // number never comes back, so the move is permanent.
  if (found.status === 'ended') permanentRedirect(`/${city}/map`);
  permanentRedirect(eventPath(city, found.event) ?? `/${city}/event/${eventId}`);
}
