// The two links every evergreen page leads with: tonight and this weekend,
// with live counts (EVERGREEN_PAGES_2027-01.md §1).
import Link from 'next/link';
import { onDates, weekendDates, type SeoEvent } from '@/lib/seo-events';

const linkStyle = { color: 'var(--wmv-ink)', fontSize: 13, fontWeight: 600, textDecoration: 'underline' } as const;

export default function LeadIn({ city, cityName, allUpcoming, today }: {
  city: string; cityName: string; allUpcoming: SeoEvent[]; today: string;
}) {
  const tonight = onDates(allUpcoming, [today]).length;
  const weekend = onDates(allUpcoming, weekendDates(today)).length;
  if (tonight + weekend === 0) return null;
  return (
    <p style={{ margin: 0, padding: '10px 16px 0', display: 'flex', flexWrap: 'wrap', gap: '6px 14px' }}>
      {tonight > 0 && <Link href={`/${city}/tonight`} style={linkStyle}>Tonight in {cityName}: {tonight} events →</Link>}
      {weekend > 0 && <Link href={`/${city}/this-weekend`} style={linkStyle}>This weekend: {weekend} events →</Link>}
    </p>
  );
}
