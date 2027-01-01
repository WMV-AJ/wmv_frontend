// Server wrapper for the canonical event detail page: per-event metadata +
// schema.org Event JSON-LD. The interactive page lives in
// ./EventPageClient.tsx ('use client').
import type { Metadata } from 'next';
import { notFound, permanentRedirect } from 'next/navigation';
import EventPageClient from './EventPageClient';
import JsonLd from '@/components/seo/JsonLd';
import { findEvent, getCityDisplayName, getCityEvents, getCityServerConfig, getEventById } from '@/lib/server-data';
import { pickMoreEvents } from '@/lib/more-events';
import { eventPath, isEventKey, isEventNumber } from '@/lib/event-link';
import { buildEventSchema } from '@/lib/seo-schema';

interface Props {
  params: Promise<{ city: string; eventId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, eventId } = await params;
  const [event, cityName] = await Promise.all([
    getEventById(city, eventId),
    getCityDisplayName(city),
  ]);

  if (!event) {
    return {
      title: `Event in ${cityName} | Where's My Vibe`,
      alternates: { canonical: `/${city}/event/${eventId}` },
    };
  }

  // The address search engines should keep is the permanent one, whichever
  // one this request came in on.
  const canonical = eventPath(city, event) ?? `/${city}/event/${eventId}`;
  const eventName = event.event_name || event.venue_name || 'Event';
  const venuePart = event.venue_name && event.event_name ? ` at ${event.venue_name}` : '';
  const title = `${eventName}${venuePart} — ${cityName} | Where's My Vibe`;
  // Some records carry a date string in event_time ("25/07/2026") — showing
  // it next to event_date reads as a duplicate; keep only real times.
  const timePart =
    typeof event.event_time === 'string' && !/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(event.event_time.trim())
      ? event.event_time
      : null;
  const description = [
    event.event_date,
    timePart,
    event.venue_area,
    event.music_genre,
  ]
    .filter(Boolean)
    .join(' · ')
    .slice(0, 155) || `${eventName} in ${cityName}.`;

  const media = Array.isArray(event.media_urls) ? event.media_urls[0] : event.media_url_1;
  const ogImage = typeof media === 'string' && /\.(jpe?g|png|webp)$/i.test(media) ? media : '/og-image-v2.png';

  return {
    title,
    description,
    alternates: { canonical },
    openGraph: { title, description, url: canonical, type: 'website', images: [ogImage] },
    twitter: { card: 'summary_large_image', title, description, images: [ogImage] },
  };
}

export default async function EventPage({ params, searchParams }: Props) {
  const { city, eventId } = await params;
  // Proposal only: ?more=top shows the more-events block right after the essentials.
  const morePosition = (await searchParams)?.more === 'top' ? 'top' : 'bottom';
  if (!isEventKey(eventId)) notFound();
  const [found, cityConfig, cityEvents] = await Promise.all([
    findEvent(city, eventId),
    getCityServerConfig(city),
    getCityEvents(city),
  ]);
  if (found.status === 'unknown') notFound();
  // An event that is no longer listed. An old daily number says nothing
  // about the night, so it moves to the city's map for good. A permanent key
  // names the venue and the date: the visitor gets a page saying the event
  // has ended, with the venue and what is on next (not-found.tsx beside this
  // file), served as a 404 so search engines drop the address.
  if (found.status === 'ended') {
    if (isEventNumber(eventId)) permanentRedirect(`/${city}/map`);
    notFound();
  }
  const event = found.event;
  // An old numeric address, or any other spelling, moves to the permanent
  // one so every event has exactly one address.
  const canonical = eventPath(city, event);
  if (canonical && canonical !== `/${city}/event/${eventId}`) permanentRedirect(canonical);
  const schema = buildEventSchema(event, cityConfig, canonical ?? `/${city}/event/${eventId}`);
  // Where to go next: other events tonight or this weekend, in the HTML.
  const more = pickMoreEvents(event, cityEvents, cityConfig, city);

  return (
    <>
      {schema && <JsonLd data={schema} />}
      <EventPageClient initialEvent={event} more={more} morePosition={morePosition} />
    </>
  );
}
