// Renders a blog post's Markdown as server HTML. It covers the GitHub
// Markdown the posts use (headings, paragraphs, bold, italics, links, bullet
// and numbered lists, pipe tables, blockquotes) and builds React elements,
// so post text is never injected as raw HTML.
//
// Links to wheresmyvibe.com and /blog become internal links; other sites open
// in a new tab. The closing "_Updated on …_" line is dropped: the page renders
// that date from data_as_of.
import Link from 'next/link';
import type { CSSProperties, ReactNode } from 'react';
import { T, displayFont } from '@/lib/theme/tokens';

const SITE = /^https:\/\/(www\.)?wheresmyvibe\.com(?=\/|$)/;

const body: CSSProperties = { fontSize: 15, lineHeight: 1.65, color: T.inkMuted, margin: '0 0 14px' };
const link: CSSProperties = { color: T.ink, textDecoration: 'underline', textUnderlineOffset: 2 };
const h2: CSSProperties = { fontFamily: displayFont, fontSize: 19, lineHeight: 1.25, fontWeight: 700, color: T.ink, margin: '32px 0 10px' };
const h3: CSSProperties = { fontSize: 16, lineHeight: 1.3, fontWeight: 650, color: T.ink, margin: '22px 0 8px' };
const cell: CSSProperties = { padding: '8px 10px', fontSize: 13, lineHeight: 1.45, color: T.inkMuted, verticalAlign: 'top', textAlign: 'left', borderTop: `1px solid ${T.lineFaint}` };

type Block =
  | { kind: 'h1' | 'h2' | 'h3' | 'p'; text: string }
  | { kind: 'ul' | 'ol' | 'quote'; items: string[] }
  | { kind: 'table'; head: string[]; rows: string[][] };

function splitRow(line: string): string[] {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());
}

function parseBlocks(markdown: string): Block[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: Block[] = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || /^_Updated on .*_\.?$/.test(line.trim())) { i += 1; continue; }
    const heading = line.match(/^(#{1,3}) (.+)$/);
    if (heading) {
      blocks.push({ kind: (['h1', 'h2', 'h3'] as const)[heading[1].length - 1], text: heading[2].trim() });
      i += 1;
      continue;
    }
    if (line.trim().startsWith('|') && /^\s*\|?\s*:?-{3,}/.test(lines[i + 1] ?? '')) {
      const head = splitRow(line);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && lines[i].trim().startsWith('|')) { rows.push(splitRow(lines[i])); i += 1; }
      blocks.push({ kind: 'table', head, rows });
      continue;
    }
    const list = line.match(/^\s*([-*]|\d+\.) /);
    if (list) {
      const ordered = /\d/.test(list[1]);
      const items: string[] = [];
      while (i < lines.length && /^\s*([-*]|\d+\.) /.test(lines[i])) {
        items.push(lines[i].replace(/^\s*([-*]|\d+\.) /, '').trim());
        i += 1;
        while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !/^\s*([-*]|\d+\.) /.test(lines[i])) {
          items[items.length - 1] += ` ${lines[i].trim()}`;
          i += 1;
        }
      }
      blocks.push({ kind: ordered ? 'ol' : 'ul', items });
      continue;
    }
    if (line.startsWith('>')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].startsWith('>')) { items.push(lines[i].replace(/^>\s?/, '')); i += 1; }
      blocks.push({ kind: 'quote', items });
      continue;
    }
    const para: string[] = [];
    while (i < lines.length && lines[i].trim() && !/^(#{1,3} |>|\s*([-*]|\d+\.) )/.test(lines[i]) && !lines[i].trim().startsWith('|')) {
      para.push(lines[i].trim());
      i += 1;
    }
    blocks.push({ kind: 'p', text: para.join('\n') });
  }
  return blocks;
}

function MdLink({ href, children }: { href: string; children: ReactNode }) {
  if (SITE.test(href) || href.startsWith('/')) {
    const path = href.replace(SITE, '') || '/';
    return <Link href={path} style={link}>{children}</Link>;
  }
  return <a href={href} target="_blank" rel="noopener noreferrer" style={link}>{children}</a>;
}

const INLINE = /\[([^\]]+)\]\(([^)\s]+)\)|\*\*(.+?)\*\*|`([^`]+)`|(?<![\w*])\*([^*\s][^*]*?)\*(?![\w*])|(?<!\w)_([^_\s][^_]*?)_(?!\w)/g;

/** Inline Markdown to React nodes. A newline inside a paragraph becomes a line break. */
function inline(text: string, key = 'i'): ReactNode[] {
  const out: ReactNode[] = [];
  let last = 0;
  let n = 0;
  for (const m of text.matchAll(INLINE)) {
    const at = m.index ?? 0;
    if (at > last) out.push(text.slice(last, at));
    const k = `${key}-${n++}`;
    if (m[1] !== undefined) out.push(<MdLink key={k} href={m[2]}>{inline(m[1], k)}</MdLink>);
    else if (m[3] !== undefined) out.push(<strong key={k} style={{ color: T.ink, fontWeight: 650 }}>{inline(m[3], k)}</strong>);
    else if (m[4] !== undefined) out.push(<code key={k}>{m[4]}</code>);
    else out.push(<em key={k}>{inline(m[5] ?? m[6], k)}</em>);
    last = at + m[0].length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out.flatMap<ReactNode>((node, index) => (typeof node === 'string' && node.includes('\n')
    ? node.split('\n').flatMap<ReactNode>((part, j) => (j === 0 ? [part] : [<br key={`${key}-br-${index}-${j}`} />, part]))
    : [node]));
}

function Table({ head, rows }: { head: string[]; rows: string[][] }) {
  // Wide tables scroll sideways inside their own box on phones; the page never does.
  return (
    <div style={{ overflowX: 'auto', margin: '4px 0 18px', border: `1px solid ${T.lineFaint}`, borderRadius: 10 }}>
      <table style={{ width: '100%', minWidth: head.length > 2 ? head.length * 130 : undefined, borderCollapse: 'collapse' }}>
        <thead>
          <tr>
            {head.map((h, i) => (
              <th key={i} scope="col" style={{ ...cell, borderTop: 'none', color: T.ink, fontWeight: 650 }}>{inline(h, `th${i}`)}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row, r) => (
            <tr key={r}>
              {row.map((c, i) => (
                <td key={i} style={i === 0 ? { ...cell, color: T.ink } : cell}>{inline(c, `td${r}-${i}`)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function BlogMarkdown({ markdown }: { markdown: string }) {
  return (
    <>
      {parseBlocks(markdown).map((block, index) => {
        const k = `b${index}`;
        switch (block.kind) {
          case 'h1':
            return (
              <h1 key={k} style={{ fontFamily: displayFont, fontSize: 28, lineHeight: 1.15, fontWeight: 700, color: T.ink, margin: '0 0 14px' }}>
                {inline(block.text, k)}
              </h1>
            );
          case 'h2':
            return <h2 key={k} style={h2}>{inline(block.text, k)}</h2>;
          case 'h3':
            return <h3 key={k} style={h3}>{inline(block.text, k)}</h3>;
          case 'p':
            return <p key={k} style={body}>{inline(block.text, k)}</p>;
          case 'ul':
          case 'ol': {
            const Tag = block.kind;
            return (
              <Tag key={k} style={{ ...body, paddingLeft: 20, listStyle: block.kind === 'ol' ? 'decimal' : 'disc' }}>
                {block.items.map((item, i) => <li key={i} style={{ marginBottom: 6 }}>{inline(item, `${k}-${i}`)}</li>)}
              </Tag>
            );
          }
          case 'quote':
            return (
              <blockquote key={k} style={{ margin: '4px 0 18px', padding: '2px 0 2px 14px', borderLeft: `3px solid ${T.accent}` }}>
                {block.items.map((item, i) => (
                  <p key={i} style={{ ...body, margin: i === block.items.length - 1 ? 0 : '0 0 6px', color: i === 0 ? T.ink : T.inkFaint, fontSize: i === 0 ? 15 : 13 }}>
                    {inline(item, `${k}-${i}`)}
                  </p>
                ))}
              </blockquote>
            );
          case 'table':
            return <Table key={k} head={block.head} rows={block.rows} />;
        }
      })}
    </>
  );
}
