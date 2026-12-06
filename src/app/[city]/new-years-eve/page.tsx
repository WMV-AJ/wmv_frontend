import type { Metadata } from 'next';
import SeasonalPage, { seasonalMetadata } from '@/components/seo/SeasonalPage';

interface Props {
  params: Promise<{ city: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { city } = await params;
  return seasonalMetadata(city, 'new-years-eve');
}

export default async function Page({ params }: Props) {
  const { city } = await params;
  return <SeasonalPage city={city} kind="new-years-eve" />;
}
