/**
 * Dollar prices in cities that do not use dollars.
 *
 * Two different things arrive with a "$":
 *  - "$0 onwards" from AllEvents, which is simply a free listing;
 *  - "$30", "RD$300" on an Instagram story. Every one checked on 1 Dec 2026
 *    belonged to a venue abroad that shares a name or handle with a local one
 *    (a Puerto Rico restaurant chain, a California comedy club), so the event
 *    is not in this city at all.
 */

const ZERO_DOLLARS = /^\s*(?:us)?\$\s*0+(?:\.0+)?(?![\d.])/i;
const SOME_DOLLARS = /\$\s*\d/;

function asText(price: unknown): string {
  return typeof price === 'string' ? price : '';
}

/** "$0", "$0 onwards": a free listing written as a price. */
export function isZeroDollarPrice(price: unknown): boolean {
  return ZERO_DOLLARS.test(asText(price));
}

/** A real dollar amount ("$30", "RD$300"), which no city on the site charges in. */
export function isForeignDollarPrice(price: unknown): boolean {
  const text = asText(price);
  return SOME_DOLLARS.test(text) && !isZeroDollarPrice(text);
}

/**
 * True for an Instagram-sourced record priced in dollars: the story belongs to
 * a venue in another country and should not be listed here. Ticketing-site
 * listings are left alone, because their venue is not guessed from a handle.
 */
export function isMisplacedForeignEvent(record: { ticket_price?: unknown; source_type?: unknown }): boolean {
  const source = typeof record.source_type === 'string' ? record.source_type : '';
  if (source.startsWith('website_')) return false;
  return isForeignDollarPrice(record.ticket_price);
}
