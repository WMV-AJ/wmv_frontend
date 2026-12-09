// Blog posts: /blog and /blog/{slug}.
// The posts are Markdown files in content/blog/, written by the marketing
// team. scripts/build-blog.mjs turns them into blog-posts.generated.ts before
// each build; this file only types and queries them.
import { BLOG_POSTS } from './blog-posts.generated';

export type BlogCity = 'dubai' | 'mumbai' | 'bangalore' | 'delhi' | 'all';

export interface BlogPostSource {
  title: string;
  slug: string;
  description: string;
  /** The city the post is about, or 'all'. Lists the post on that city's page. */
  city: string;
  /** ISO date, datePublished. */
  published: string;
  /** ISO date of the data in the post, dateModified and "Updated on". */
  data_as_of: string;
  /** GitHub Markdown, starting with the post's H1. */
  body: string;
}

export interface BlogFaq {
  q: string;
  a: string;
}

/** Newest first. */
export function allPosts(): BlogPostSource[] {
  return BLOG_POSTS;
}

export function getPost(slug: string): BlogPostSource | undefined {
  return BLOG_POSTS.find((post) => post.slug === slug);
}

/** Posts listed on a city's page: that city's posts and the ones for every city. */
export function postsForCity(city: string): BlogPostSource[] {
  return BLOG_POSTS.filter((post) => post.city === city || post.city === 'all');
}

/** The post's H1, which is shorter than its title. Falls back to the title. */
export function postHeading(post: BlogPostSource): string {
  const m = post.body.match(/^# (.+)$/m);
  return m ? m[1].trim() : post.title;
}

/**
 * Question and answer pairs under the "Questions people ask" heading: a
 * paragraph whose first line is a bold question, then the answer. The same
 * text is on the page, so the FAQPage markup matches what people see.
 */
export function postFaq(post: BlogPostSource): BlogFaq[] {
  const section = post.body.split(/^## /m).find((part) => /^Questions people ask\b/.test(part));
  if (!section) return [];
  const faq: BlogFaq[] = [];
  for (const block of section.split(/\n\s*\n/).slice(1)) {
    const lines = block.trim().split('\n');
    const q = lines[0].match(/^\*\*(.+)\*\*$/);
    if (!q) continue;
    let a = lines.slice(1).join(' ').trim();
    if (!a) continue;
    // Plain text for the markup: drop link targets and emphasis marks.
    a = a.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1').replace(/\*\*|__/g, '').replace(/(^|\W)_([^_]+)_(?=\W|$)/g, '$1$2');
    faq.push({ q: q[1].trim(), a });
  }
  return faq;
}
