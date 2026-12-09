// One blog post: /blog/{slug}. The text is the marketing team's Markdown
// (content/blog/{slug}.md); this page adds the date line, links to the live
// city lists and other guides, and BlogPosting, FAQPage and BreadcrumbList
// markup. Every post is built at build time.
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import MarketingShell from '@/components/marketing/MarketingShell';
import BlogMarkdown from '@/components/blog/BlogMarkdown';
import JsonLd from '@/components/seo/JsonLd';
import { allPosts, getPost, postFaq, postHeading, postsForCity } from '@/content/blog';
import { getCityServerConfig } from '@/lib/server-data';
import { formatLongDate } from '@/lib/seo-events';
import { T } from '@/lib/theme/tokens';

const BASE = 'https://wheresmyvibe.com';
const OG_IMAGE = '/og-image-v2.png';

interface Props {
  params: Promise<{ slug: string }>;
}

export const dynamicParams = false;

export function generateStaticParams(): { slug: string }[] {
  return allPosts().map((post) => ({ slug: post.slug }));
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) return {};
  const path = `/blog/${post.slug}`;
  return {
    title: `${post.title} | Where's My Vibe`,
    description: post.description,
    alternates: { canonical: path },
    openGraph: {
      title: post.title, description: post.description, url: path, type: 'article',
      publishedTime: post.published, modifiedTime: post.data_as_of, images: [OG_IMAGE],
    },
    twitter: { card: 'summary_large_image', title: post.title, description: post.description, images: [OG_IMAGE] },
  };
}

const small = { fontSize: 13, lineHeight: 1.5, color: T.inkFaint, margin: 0 } as const;
const linkStyle = { color: T.ink, fontSize: 14, textDecoration: 'underline', display: 'inline-flex', alignItems: 'center', minHeight: 44 } as const;

export default async function BlogPostPage({ params }: Props) {
  const { slug } = await params;
  const post = getPost(slug);
  if (!post) notFound();

  const url = `${BASE}/blog/${post.slug}`;
  const cityName = post.city === 'all' ? null : (await getCityServerConfig(post.city)).displayName;
  const faq = postFaq(post);
  const more = (post.city === 'all' ? allPosts() : postsForCity(post.city)).filter((p) => p.slug !== post.slug).slice(0, 5);

  const posting = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: post.description,
    datePublished: post.published,
    dateModified: post.data_as_of,
    url,
    mainEntityOfPage: url,
    image: `${BASE}${OG_IMAGE}`,
    inLanguage: 'en',
    author: { '@type': 'Organization', name: "Where's My Vibe", url: BASE },
    publisher: { '@type': 'Organization', name: "Where's My Vibe", url: BASE, logo: { '@type': 'ImageObject', url: `${BASE}/logo.png` } },
    ...(cityName ? { about: { '@type': 'Place', name: cityName } } : {}),
  };
  const breadcrumbs = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: `${BASE}/` },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: `${BASE}/blog` },
      { '@type': 'ListItem', position: 3, name: postHeading(post), item: url },
    ],
  };
  const faqSchema = faq.length > 0 ? {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: faq.map((item) => ({ '@type': 'Question', name: item.q, acceptedAnswer: { '@type': 'Answer', text: item.a } })),
  } : null;

  return (
    <MarketingShell>
      <JsonLd data={posting} />
      <JsonLd data={breadcrumbs} />
      {faqSchema && <JsonLd data={faqSchema} />}
      <article style={{ padding: '20px 18px 8px' }}>
        <nav aria-label="Breadcrumb" style={{ ...small, marginBottom: 14 }}>
          <Link href="/blog" style={{ color: T.inkMuted, textDecoration: 'none' }}>Blog</Link>
          {cityName && <> · {cityName}</>}
        </nav>
        <BlogMarkdown markdown={post.body} />
        <p style={{ ...small, marginTop: 24 }}>
          Updated on {formatLongDate(post.data_as_of)}
          {post.published !== post.data_as_of && <>. First published on {formatLongDate(post.published)}</>}.
        </p>
      </article>

      <section style={{ padding: '8px 18px 0' }}>
        {post.city !== 'all' && (
          <>
            <h2 style={{ fontSize: 15, fontWeight: 650, color: T.ink, margin: '20px 0 2px' }}>Live lists for {cityName}</h2>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'flex', flexWrap: 'wrap', columnGap: 18 }}>
              <li><Link href={`/${post.city}/tonight`} style={linkStyle}>Tonight</Link></li>
              <li><Link href={`/${post.city}/this-weekend`} style={linkStyle}>This weekend</Link></li>
              <li><Link href={`/${post.city}/free-events`} style={linkStyle}>Free entry</Link></li>
              <li><Link href={`/${post.city}`} style={linkStyle}>The {cityName} map</Link></li>
            </ul>
          </>
        )}
        {more.length > 0 && (
          <>
            <h2 style={{ fontSize: 15, fontWeight: 650, color: T.ink, margin: '20px 0 2px' }}>More guides</h2>
            <ul style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {more.map((p) => (
                <li key={p.slug}><Link href={`/blog/${p.slug}`} style={linkStyle}>{postHeading(p)}</Link></li>
              ))}
            </ul>
          </>
        )}
      </section>
    </MarketingShell>
  );
}
