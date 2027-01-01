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
import { formatDay } from '@/lib/seo-events';

interface Props {
  params: Promise<{ city: string; eventId: string }>;
  searchParams?: Promise<Record<string, string | string[] | undefined>>;
}

/**
 * Search title for an event. A single named act leads ("Noel Cordeiro: SOBO
 * Comedy Nights at Backspace, Mumbai, Thu 10 Dec"), because act plus city is what people
 * search; otherwise the event's own name leads.
 */
function eventTitle(event: any, eventName: string, cityName: string, day: string | null): string {
  const venue = event.venue_name && event.venue_name !== eventName ? event.venue_name : null;
  const act = typeof event.artist === 'string' ? event.artist.trim() : '';
  // One act with a full name ("Noel Cordeiro"); a lone first name ("Sam") is a host, not a search.
  const singleAct = act && !/[,&/+]| and | x /i.test(act) && act.includes(' ') && act.length <= 40;
  if (singleAct && !eventName.toLowerCase().includes(act.toLowerCase())) {
    // The event's name stays in: one act often has two shows at one venue on one night.
    return `${act}: ${eventName}${venue ? ` at ${venue}` : ''}, ${cityName}${day ? `, ${day}` : ''}`;
  }
  return `${eventName}${venue ? ` at ${venue}` : ''}, ${cityName}${day ? `: ${day}` : ''}`;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city, eventId } = await params;
  const [event, cityName, cfg] = await Promise.all([
    getEventById(city, eventId),
    getCityDisplayName(city),
    getCityServerConfig(city),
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
  const day = typeof event.event_date === 'string' && /^\d{4}-\d{2}-\d{2}/.test(event.event_date)
    ? formatDay(event.event_date.slice(0, 10))
    : event.event_date || null;
  const title = `${eventTitle(event, eventName, cityName, day)} | Where's My Vibe`;
  // Some records carry a date string in event_time ("25/07/2026") — showing
  // it next to event_date reads as a duplicate; keep only real times.
  const timePart =
    typeof event.event_time === 'string' && !/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(event.event_time.trim())
      ? event.event_time
      : null;
  // "{Event} at {Venue}, {Area}, {City} on Sat 3 Jan: 8:00 PM, INR 499. From the venue's Instagram."
  const date = typeof event.event_date === 'string' ? event.event_date.slice(0, 10) : '';
  const where = [event.venue_name, event.venue_area, cityName].filter(Boolean).join(', ');
  const when = /^\d{4}-\d{2}-\d{2}$/.test(date) ? ` on ${formatDay(date)}` : '';
  const price = typeof event.ticket_price === 'string' || typeof event.ticket_price === 'number'
    ? String(event.ticket_price).trim() : '';
  // A bare number gets the city's currency, as the page shows it ("AED 70").
  const shownPrice = !price || price === '0' || /^(none|null)$/i.test(price) ? null
    : /^\d[\d,.]*(\s*onwards|\+)?$/i.test(price) ? `${cfg.currency} ${price}` : price;
  const facts = [timePart, shownPrice].filter(Boolean).join(', ');
  const source = String(event.source_type || '').startsWith('website_') ? 'From a public ticket listing.' : "From the venue's own post.";
  const description = `${event.event_name || eventName}${where ? ` at ${where}` : ''}${when}${facts ? `: ${facts}` : ''}. ${source}`
    .replace(/\s+/g, ' ').slice(0, 200);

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
