import { parse, sanitizeBlocks, TONES } from './content';
import { isList } from './tags';

/** The document as JSON: for storing, or for a renderer of your own. `fromBlocks` gives the same document back. */

export type BlockType = 'paragraph' | 'heading' | 'list' | 'checklist' | 'quote' | 'callout' | 'code' | 'image' | 'embed' | 'divider' | 'table';
type Align = 'center' | 'right' | 'justify' | 'end' | undefined;
interface Cell { header?: boolean | undefined; colspan?: number | undefined; rowspan?: number | undefined; align?: Align }
export interface DocBlock {
  type: BlockType;
  /** Inline content as sanitised HTML (paragraph, heading, quote, callout). */
  html?: string | undefined;
  level?: 1 | 2 | 3 | 4 | undefined;
  align?: Align;
  ordered?: boolean | undefined;
  /** The first number of a numbered list that does not start at 1. */
  start?: number | undefined;
  items?: { html: string; checked?: boolean; align?: Align }[];
  tone?: (typeof TONES)[number] | undefined;
  text?: string | undefined;
  lang?: string | undefined;
  src?: string | undefined;
  /** What a picture shows, or the title of a video. */
  alt?: string | undefined;
  /** Where a picture links to. */
  href?: string | undefined;
  caption?: string | undefined;
  width?: 'wide' | 'full' | undefined;
  /** The cells of a table, row by row, as sanitised HTML. */
  rows?: string[][] | undefined;
  /** The table has header cells: its first row, unless `cells` says which. */
  header?: boolean | undefined;
  /** How many of the rows stand in the table's `<thead>`. */
  head?: number | undefined;
  /** What each cell of `rows` is besides its text, for a table with joined, aligned or other header cells. */
  cells?: Cell[][] | undefined;
}

const alignOf = (el: HTMLElement): { align?: Align } => {
  const a = el.style.textAlign;
  return a === 'center' || a === 'right' || a === 'justify' || a === 'end' ? { align: a } : {};
};

function tableBlock(table: HTMLTableElement): DocBlock {
  const rows = [...table.rows].map((row) => [...row.cells]);
  const header = !!table.querySelector('th');
  const cells = rows.map((row) => row.map((c) => ({
    ...(c.tagName === 'TH' ? { header: true } : {}), ...(c.colSpan > 1 ? { colspan: c.colSpan } : {}), ...(c.rowSpan > 1 ? { rowspan: c.rowSpan } : {}), ...alignOf(c),
  })));
  // A plain table has headers in its first row or none, and nothing else to say of its cells.
  const plain = cells.every((row, r) => row.every((c) => JSON.stringify(c) === (header && r === 0 ? '{"header":true}' : '{}')));
  const head = table.tHead?.rows.length;
  return { type: 'table', rows: rows.map((row) => row.map((c) => c.innerHTML)), header, ...(head ? { head } : {}), ...(plain ? {} : { cells }) };
}

function figureBlock(figure: HTMLElement): DocBlock | undefined {
  const width = figure.getAttribute('data-width');
  const caption = figure.querySelector('figcaption')?.innerHTML.trim();
  const extra: Pick<DocBlock, 'width' | 'caption'> = { ...(width === 'wide' || width === 'full' ? { width } : {}), ...(caption ? { caption } : {}) };
  const frame = figure.querySelector('iframe');
  if (frame) return { type: 'embed', src: frame.getAttribute('src') ?? '', ...(frame.title && frame.title !== 'Video' ? { alt: frame.title } : {}), ...extra };
  const img = figure.querySelector('img');
  const href = img?.closest('a')?.getAttribute('href');
  return img ? { type: 'image', src: img.getAttribute('src') ?? '', alt: img.alt, ...(href ? { href } : {}), ...extra } : undefined;
}

function blockOf(el: HTMLElement): DocBlock | undefined {
  const html = el.innerHTML;
  if (el instanceof HTMLTableElement) return tableBlock(el);
  if (isList(el)) {
    const ticks = el.hasAttribute('data-checklist');
    const start = Number(el.getAttribute('start') ?? 1);
    const items = [...el.querySelectorAll<HTMLElement>(':scope > li')].map((li) => ({ html: li.innerHTML, ...(ticks ? { checked: li.getAttribute('data-checked') === 'true' } : {}), ...alignOf(li) }));
    return ticks ? { type: 'checklist', items } : { type: 'list', ordered: el.tagName === 'OL', ...(start === 1 ? {} : { start }), items };
  }
  switch (el.tagName) {
    case 'P': return { type: 'paragraph', html };
    case 'H1': return { type: 'heading', level: 1, html };
    case 'H2': return { type: 'heading', level: 2, html };
    case 'H3': return { type: 'heading', level: 3, html };
    case 'H4': return { type: 'heading', level: 4, html };
    case 'BLOCKQUOTE': return { type: 'quote', html };
    case 'ASIDE': return { type: 'callout', tone: TONES.find((t) => t === el.getAttribute('data-tone')), html };
    case 'PRE': { const lang = el.getAttribute('data-lang'); return { type: 'code', text: el.textContent ?? '', ...(lang ? { lang } : {}) }; }
    case 'HR': return { type: 'divider' };
    case 'FIGURE': return figureBlock(el);
    default: return undefined;
  }
}

/** The document as a list of blocks: for storing, for a renderer of your own, or to build pages from. */
export function toBlocks(html: string): DocBlock[] {
  return [...parse(sanitizeBlocks(html)).querySelectorAll<HTMLElement>(':scope > *')].flatMap((el) => {
    const block = blockOf(el);
    return block ? { ...block, ...alignOf(el) } : [];
  });
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const attrs = (list: Record<string, string | number | undefined>) => Object.entries(list).map(([name, v]) => (v === undefined ? '' : ` ${name}="${esc(String(v))}"`)).join('');
const style = (of: { align?: Align }) => (of.align ? `text-align: ${of.align}` : undefined);

function tableHtml({ rows = [], header, head = 0, cells }: DocBlock): string {
  const html = rows.map((row, r) => `<tr>${row.map((text, c) => {
    const cell: Cell = cells ? cells[r]?.[c] ?? {} : { header: header && r === 0 };
    const tag = cell.header ? 'th' : 'td';
    return `<${tag}${attrs({ colspan: cell.colspan, rowspan: cell.rowspan, style: style(cell) })}>${text}</${tag}>`;
  }).join('')}</tr>`);
  return `<table><thead>${html.slice(0, head).join('')}</thead><tbody>${html.slice(head).join('')}</tbody></table>`;
}

/** HTML from blocks (the reverse of {@link toBlocks}), sanitised. */
export function fromBlocks(blocks: DocBlock[]): string {
  const html = blocks.map((b) => {
    const text = b.html ?? '';
    const own = attrs({ style: style(b) });
    const figure = (inner: string) => `<figure${attrs({ 'data-width': b.width, style: style(b) })}>${inner}${b.caption ? `<figcaption>${b.caption}</figcaption>` : ''}</figure>`;
    const items = () => (b.items ?? []).map((i) => `<li${attrs({ 'data-checked': i.checked ? 'true' : undefined, style: style(i) })}>${i.html}</li>`).join('');
    switch (b.type) {
      case 'paragraph': return `<p${own}>${text}</p>`;
      case 'heading': return `<h${b.level ?? 2}${own}>${text}</h${b.level ?? 2}>`;
      case 'quote': return `<blockquote${own}>${text}</blockquote>`;
      case 'callout': return `<aside${attrs({ 'data-tone': b.tone, style: style(b) })}>${text}</aside>`;
      case 'list': return b.ordered ? `<ol${attrs({ start: b.start })}>${items()}</ol>` : `<ul>${items()}</ul>`;
      case 'checklist': return `<ul data-checklist>${items()}</ul>`;
      case 'code': return `<pre${attrs({ 'data-lang': b.lang })}><code>${esc(b.text ?? '')}</code></pre>`;
      case 'divider': return '<hr>';
      case 'image': { const img = `<img${attrs({ src: b.src, alt: b.alt })}>`; return figure(b.href ? `<a${attrs({ href: b.href })}>${img}</a>` : img); }
      case 'embed': return figure(`<iframe${attrs({ src: b.src, title: b.alt })}></iframe>`);
      case 'table': return tableHtml(b);
      default: return '';
    }
  }).join('');
  return sanitizeBlocks(html);
}
