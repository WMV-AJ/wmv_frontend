// The blog index: /blog. Every guide, newest first, with its city and date.
import type { Metadata } from 'next';
import Link from 'next/link';
import MarketingShell from '@/components/marketing/MarketingShell';
import JsonLd from '@/components/seo/JsonLd';
import { allPosts, postHeading } from '@/content/blog';
import { getCityServerConfig } from '@/lib/server-data';
import { formatLongDate } from '@/lib/seo-events';
import { T, displayFont } from '@/lib/theme/tokens';

const BASE = 'https://wheresmyvibe.com';
const TITLE = "Guides to what's on: Christmas, New Year and the month ahead";
const DESCRIPTION = "Where's My Vibe guides to events in Dubai, Mumbai, Bangalore and Delhi NCR, written from the venues' own listings: Christmas, New Year's Eve, the month ahead and free nights.";

export const metadata: Metadata = {
  title: `${TITLE} | Where's My Vibe`,
  description: DESCRIPTION,
  alternates: { canonical: '/blog' },
  openGraph: { title: TITLE, description: DESCRIPTION, url: '/blog', type: 'website', images: ['/og-image-v2.png'] },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['/og-image-v2.png'] },
};

export default async function BlogIndexPage() {
  const posts = allPosts();
  const names = new Map<string, string>(await Promise.all(
    [...new Set(posts.map((p) => p.city))].map(async (city): Promise<[string, string]> => [
      city, city === 'all' ? 'All cities' : (await getCityServerConfig(city)).displayName,
    ]),
  ));
  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'Where’s My Vibe guides',
    itemListElement: posts.map((post, index) => ({
      '@type': 'ListItem', position: index + 1, url: `${BASE}/blog/${post.slug}`, name: postHeading(post),
    })),
  };

  return (
    <MarketingShell>
      <JsonLd data={itemList} />
      <section style={{ padding: '28px 18px 8px' }}>
        <h1 style={{ fontFamily: displayFont, fontSize: 28, lineHeight: 1.15, fontWeight: 700, color: T.ink, margin: '0 0 10px' }}>
          Guides
        </h1>
        <p style={{ fontSize: 15, lineHeight: 1.6, color: T.inkMuted, margin: '0 0 8px' }}>
          What is on for Christmas, New Year and the month ahead, counted from the events venues have posted. Each guide
          links to the live lists, which change every day.
        </p>
        <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {posts.map((post) => (
            <li key={post.slug} style={{ borderTop: `1px solid ${T.lineFaint}` }}>
              <Link href={`/blog/${post.slug}`} style={{ display: 'block', padding: '16px 0', textDecoration: 'none' }}>
                <span style={{ display: 'block', fontSize: 11, letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 700, color: T.accentInk, marginBottom: 6 }}>
                  {names.get(post.city)}
                </span>
                <span style={{ display: 'block', fontSize: 17, lineHeight: 1.3, fontWeight: 650, color: T.ink }}>{postHeading(post)}</span>
                <span style={{ display: 'block', fontSize: 13.5, lineHeight: 1.5, color: T.inkMuted, marginTop: 6 }}>{post.description}</span>
                <span style={{ display: 'block', fontSize: 12, color: T.inkFaint, marginTop: 8 }}>Updated {formatLongDate(post.data_as_of)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </MarketingShell>
  );
}
