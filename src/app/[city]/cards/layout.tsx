// Server wrapper for the list view. The page itself is a client component and
// cannot export metadata, so every city's list used to share the site-wide
// title and had no canonical address.
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { getCityDisplayName } from '@/lib/server-data';

interface Props {
  params: Promise<{ city: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city } = await params;
  const name = await getCityDisplayName(city);
  const title = `${name} events by date — what’s on | Where’s My Vibe`;
  const description = `Everything on in ${name}, day by day: club nights, live music, comedy, brunches and more. Search and filter by date, area and category.`;

  return {
    title,
    description,
    alternates: { canonical: `/${city}/cards` },
    openGraph: { title, description, url: `/${city}/cards`, type: 'website', images: ['/og-image-v2.png'] },
  };
}

export default function CardsLayout({ children }: { children: ReactNode }) {
  return children;
}
