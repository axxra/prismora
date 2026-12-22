import { safeUrl } from '../safe-url';
/**
 * The content of <pm-block-editor>: what HTML it keeps, and the same document as JSON blocks and as Markdown.
 * Pure functions on the DOM (no element), so they run in tests and on a page that only shows saved content.
 */

/** Block-level tags a document is made of. */
export const BLOCK_TAGS = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'UL', 'OL', 'BLOCKQUOTE', 'PRE', 'FIGURE', 'HR', 'ASIDE', 'TABLE']);
const INLINE = new Set(['STRONG', 'EM', 'U', 'S', 'CODE', 'MARK', 'A', 'BR', 'SUB', 'SUP']);
const INSIDE = new Set(['LI', 'IMG', 'FIGCAPTION', 'IFRAME', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']);
const DROP = new Set(['SCRIPT', 'STYLE', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH', 'HEAD', 'TITLE', 'META', 'LINK', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA', 'FORM']);
const RENAME: Record<string, string> = { B: 'STRONG', I: 'EM', STRIKE: 'S', DEL: 'S', H5: 'H4', H6: 'H4', DIV: 'P', SECTION: 'P', ARTICLE: 'P', HEADER: 'P', FOOTER: 'P', INS: 'U' };
const SAFE_IMG = /^(https?:|\/(?![/\\])|data:image\/(png|jpe?g|gif|webp|avif);base64,|blob:)/i;
const ALIGN = new Set(['left', 'center', 'right', 'justify', 'start', 'end']);
const ALIGNABLE = new Set(['P', 'H1', 'H2', 'H3', 'H4', 'LI', 'BLOCKQUOTE', 'ASIDE', 'TH', 'TD', 'FIGURE']);
export const TONES = ['info', 'success', 'warning', 'danger', 'neutral'] as const;
export const WIDTHS = ['normal', 'wide', 'full'] as const;

/** The player address of a video page (YouTube, Vimeo), or undefined: only these are ever embedded. */
export function embedUrl(url: string): string | undefined {
  let u: URL;
  try { u = new URL(url.trim()); } catch { return undefined; }
  if (u.protocol !== 'https:') return undefined;
  const host = u.hostname.replace(/^www\./, '');
  const yt = host === 'youtu.be' ? u.pathname.slice(1) : /(^|\.)youtube(-nocookie)?\.com$/.test(host)
    ? (u.searchParams.get('v') ?? u.pathname.match(/^\/(?:embed|shorts|live)\/([\w-]{6,})/)?.[1]) : undefined;
  if (yt && /^[\w-]{6,20}$/.test(yt)) return `https://www.youtube-nocookie.com/embed/${yt}`;
  const vimeo = host === 'vimeo.com' ? u.pathname.match(/^\/(\d{5,12})/)?.[1] : host === 'player.vimeo.com' ? u.pathname.match(/^\/video\/(\d{5,12})/)?.[1] : undefined;
  if (vimeo) return `https://player.vimeo.com/video/${vimeo}`;
  return undefined;
}

/**
 * Reduce HTML to the blocks and marks the editor knows. Unknown wrappers are unwrapped (their text kept), dangerous
 * elements go with their content, and attributes are dropped except: link targets, image sources and text, text
 * alignment, the width of a figure, the tone of a callout, a code block's language, a checklist's ticks, and the
 * player address of a YouTube or Vimeo video. Sanitise again on the server before storing or showing it.
 */
export function sanitizeBlocks(input: string, inlinePaste = false): string {
  const doc = new DOMParser().parseFromString(`<body>${input}</body>`, 'text/html');
  const out = document.createElement('div');
  const copy = (from: Element, to: Node, inBlock: boolean) => {
    for (const child of [...from.childNodes]) {
      if (child.nodeType === Node.TEXT_NODE) {
        const text = child.textContent ?? '';
        to.appendChild(document.createTextNode(text));
        continue;
      }
      if (child.nodeType !== Node.ELEMENT_NODE) continue;
      const el = child as Element;
      let tag = el.tagName.toUpperCase();
      if (DROP.has(tag)) continue;
      tag = RENAME[tag] ?? tag;
      // A wrapper that holds blocks (a <div> around paragraphs) is unwrapped, not turned into one paragraph.
      if (tag === 'P' && [...el.children].some((c) => BLOCK_TAGS.has(RENAME[c.tagName] ?? c.tagName))) { copy(el, to, inBlock); continue; }
      const known = BLOCK_TAGS.has(tag) || INLINE.has(tag) || INSIDE.has(tag);
      if (!known) { copy(el, to, inBlock); continue; }
      // Blocks inside a block (a paragraph in a list item, pasted) keep only their text there.
      if (inBlock && BLOCK_TAGS.has(tag) && !['UL', 'OL', 'PRE', 'TABLE'].includes(tag)) {
        if (to.lastChild && to.lastChild.nodeName !== 'BR') to.appendChild(document.createElement('br'));
        copy(el, to, true);
        continue;
      }
      if (!inBlock && INSIDE.has(tag) && tag !== 'IMG' && tag !== 'IFRAME') { copy(el, to, false); continue; }
      const node = document.createElement(tag.toLowerCase());
      const attr = (n: string) => (el.getAttribute(n) ?? '').trim();
      if (tag === 'A') {
        const href = attr('href');
        if (!safeUrl(href)) { copy(el, to, inBlock); continue; }
        node.setAttribute('href', href);
        if (/^https?:/i.test(href)) node.setAttribute('rel', 'noopener noreferrer');
      }
      if (tag === 'IMG') {
        const src = attr('src');
        if (!SAFE_IMG.test(src)) continue;
        node.setAttribute('src', src);
        node.setAttribute('alt', attr('alt'));
        // A bare picture at the top level becomes a figure.
        if (!inBlock && el.parentElement?.tagName !== 'FIGURE') { const f = document.createElement('figure'); f.appendChild(node); to.appendChild(f); continue; }
      }
      if (tag === 'IFRAME') {
        const src = embedUrl(attr('src'));
        if (!src) continue;
        node.setAttribute('src', src);
        node.setAttribute('title', attr('title') || 'Video');
        node.setAttribute('loading', 'lazy');
        node.setAttribute('allowfullscreen', '');
        node.setAttribute('referrerpolicy', 'strict-origin-when-cross-origin');
        node.setAttribute('allow', 'encrypted-media; picture-in-picture; fullscreen');
        if (!inBlock) { const f = document.createElement('figure'); f.setAttribute('data-embed', ''); f.appendChild(node); to.appendChild(f); continue; }
      }
      if (tag === 'FIGURE') {
        const w = attr('data-width');
        if ((WIDTHS as readonly string[]).includes(w) && w !== 'normal') node.setAttribute('data-width', w);
        if (el.hasAttribute('data-embed') || el.querySelector('iframe')) node.setAttribute('data-embed', '');
      }
      if (tag === 'ASIDE') {
        const t = attr('data-tone');
        node.setAttribute('data-tone', (TONES as readonly string[]).includes(t) ? t : 'info');
      }
      if (tag === 'PRE') {
        const lang = (attr('data-lang') || el.querySelector('code')?.className.match(/language-([\w+-]+)/)?.[1] || '').toLowerCase();
        if (/^[\w+-]{1,20}$/.test(lang)) node.setAttribute('data-lang', lang);
        // A code block is its text: no marks inside.
        const code = document.createElement('code');
        code.textContent = el.textContent ?? '';
        node.appendChild(code);
        to.appendChild(node);
        continue;
      }
      if (tag === 'UL' && el.hasAttribute('data-checklist')) node.setAttribute('data-checklist', '');
      if (tag === 'LI' && (attr('data-checked') === 'true' || el.querySelector(':scope > input[type="checkbox"]:checked'))) node.setAttribute('data-checked', 'true');
      if (tag === 'TH' || tag === 'TD') { const span = Number(attr('colspan')); if (span > 1 && span < 20) node.setAttribute('colspan', String(span)); }
      if (ALIGNABLE.has(tag)) {
        const a = ((el as HTMLElement).style?.textAlign || attr('align') || attr('data-align')).toLowerCase();
        if (ALIGN.has(a) && a !== 'start' && a !== 'left') node.setAttribute('style', `text-align: ${a}`);
      }
      copy(el, node, true);
      // Empty blocks are kept as a line (<p><br></p>) so the caret can reach them; empty marks go.
      if (INLINE.has(tag) && tag !== 'BR' && !node.textContent && !node.querySelector('img')) continue;
      to.appendChild(node);
    }
  };
  copy(doc.body, out, false);
  // Glue only adjacent inline content. A clipboard fragment can join the current line directly.
  if (inlinePaste && ![...out.children].some(el => BLOCK_TAGS.has(el.tagName))) return out.innerHTML;
  let run: HTMLElement | undefined;
  for (const node of [...out.childNodes]) {
    if (BLOCK_TAGS.has(node.nodeName)) { run = undefined; continue; }
    if (!run && node.nodeType === Node.TEXT_NODE && !node.textContent?.trim()) { node.remove(); continue; }
    if (!run) run = out.insertBefore(document.createElement('p'), node);
    run.append(node);
  }
  return out.innerHTML;
}

/* ---------------------------------------------------------------- JSON ---------------------------------------------------------------- */

export type BlockType = 'paragraph' | 'heading' | 'list' | 'checklist' | 'quote' | 'callout' | 'code' | 'image' | 'embed' | 'divider' | 'table';
export interface DocBlock {
  type: BlockType;
  /** Inline content as sanitised HTML (paragraph, heading, quote, callout). */
  html?: string | undefined;
  level?: 1 | 2 | 3 | 4 | undefined;
  align?: 'center' | 'right' | 'justify' | undefined;
  ordered?: boolean | undefined;
  items?: { html: string; checked?: boolean }[];
  tone?: (typeof TONES)[number] | undefined;
  text?: string | undefined;
  lang?: string | undefined;
  src?: string | undefined;
  alt?: string | undefined;
  caption?: string | undefined;
  width?: 'wide' | 'full' | undefined;
  rows?: string[][] | undefined;
  header?: boolean | undefined;
}

const alignOf = (el: Element) => {
  const a = (el as HTMLElement).style?.textAlign;
  return a === 'center' || a === 'right' || a === 'justify' ? a : undefined;
};

/** The document as a list of blocks: for storing, for a renderer of your own, or to build pages from. */
export function toBlocks(html: string): DocBlock[] {
  const box = document.createElement('div');
  box.innerHTML = sanitizeBlocks(html);
  const blocks: DocBlock[] = [];
  for (const el of [...box.children]) {
    const tag = el.tagName;
    const align = alignOf(el);
    const b = (block: DocBlock) => blocks.push(align ? { ...block, align } : block);
    if (tag === 'P') b({ type: 'paragraph', html: el.innerHTML });
    else if (/^H[1-4]$/.test(tag)) b({ type: 'heading', level: Number(tag[1]) as 1 | 2 | 3 | 4, html: el.innerHTML });
    else if (tag === 'UL' && el.hasAttribute('data-checklist')) b({ type: 'checklist', items: [...el.children].map((li) => ({ html: li.innerHTML, checked: li.getAttribute('data-checked') === 'true' })) });
    else if (tag === 'UL' || tag === 'OL') b({ type: 'list', ordered: tag === 'OL', items: [...el.children].map((li) => ({ html: li.innerHTML })) });
    else if (tag === 'BLOCKQUOTE') b({ type: 'quote', html: el.innerHTML });
    else if (tag === 'ASIDE') b({ type: 'callout', tone: el.getAttribute('data-tone') as DocBlock['tone'], html: el.innerHTML });
    else if (tag === 'PRE') b({ type: 'code', text: el.textContent ?? '', ...(el.getAttribute('data-lang') ? { lang: el.getAttribute('data-lang')! } : {}) });
    else if (tag === 'HR') b({ type: 'divider' });
    else if (tag === 'FIGURE') {
      const width = el.getAttribute('data-width') as DocBlock['width'] | null;
      const caption = el.querySelector('figcaption')?.innerHTML.trim();
      const extra = { ...(width ? { width } : {}), ...(caption ? { caption } : {}) };
      const frame = el.querySelector('iframe');
      const img = el.querySelector('img');
      if (frame) b({ type: 'embed', src: frame.getAttribute('src')!, ...extra });
      else if (img) b({ type: 'image', src: img.getAttribute('src')!, alt: img.getAttribute('alt') ?? '', ...extra });
    } else if (tag === 'TABLE') {
      const rows = [...el.querySelectorAll('tr')].map((tr) => [...tr.children].map((c) => c.innerHTML));
      b({ type: 'table', rows, header: !!el.querySelector('th') });
    }
  }
  return blocks;
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** HTML from blocks (the reverse of {@link toBlocks}), sanitised. */
export function fromBlocks(blocks: DocBlock[]): string {
  const style = (b: DocBlock) => (b.align ? ` style="text-align: ${b.align}"` : '');
  const html = blocks.map((b) => {
    switch (b.type) {
      case 'paragraph': return `<p${style(b)}>${b.html ?? ''}</p>`;
      case 'heading': return `<h${b.level ?? 2}${style(b)}>${b.html ?? ''}</h${b.level ?? 2}>`;
      case 'quote': return `<blockquote${style(b)}>${b.html ?? ''}</blockquote>`;
      case 'callout': return `<aside data-tone="${b.tone ?? 'info'}"${style(b)}>${b.html ?? ''}</aside>`;
      case 'list': { const t = b.ordered ? 'ol' : 'ul'; return `<${t}>${(b.items ?? []).map((i) => `<li>${i.html}</li>`).join('')}</${t}>`; }
      case 'checklist': return `<ul data-checklist>${(b.items ?? []).map((i) => `<li${i.checked ? ' data-checked="true"' : ''}>${i.html}</li>`).join('')}</ul>`;
      case 'code': return `<pre${b.lang ? ` data-lang="${esc(b.lang)}"` : ''}><code>${esc(b.text ?? '')}</code></pre>`;
      case 'divider': return '<hr>';
      case 'image': return `<figure${b.width ? ` data-width="${b.width}"` : ''}><img src="${esc(b.src ?? '')}" alt="${esc(b.alt ?? '')}">${b.caption ? `<figcaption>${b.caption}</figcaption>` : ''}</figure>`;
      case 'embed': return `<figure data-embed${b.width ? ` data-width="${b.width}"` : ''}><iframe src="${esc(b.src ?? '')}"></iframe>${b.caption ? `<figcaption>${b.caption}</figcaption>` : ''}</figure>`;
      case 'table': return `<table><tbody>${(b.rows ?? []).map((r, i) => `<tr>${r.map((c) => (b.header && i === 0 ? `<th>${c}</th>` : `<td>${c}</td>`)).join('')}</tr>`).join('')}</tbody></table>`;
      default: return '';
    }
  }).join('');
  return sanitizeBlocks(html);
}

/* -------------------------------------------------------------- Markdown -------------------------------------------------------------- */

/** Inline HTML as Markdown: bold, italic, strikethrough, code, links, highlight; underline stays HTML. */
const escapeMd = (text: string) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  .replace(/([\\`*_[\]~])/g, '\\$1').replace(/^(\s*)([#>+-]|\d+[.)])(?=\s|$)/gm, (_, indent, marker: string) => indent + marker.slice(0, -1) + '\\' + marker.slice(-1));
const mdTarget = (url: string) => url.replace(/[()\s\\<>]/g, c => '%' + c.charCodeAt(0).toString(16));
const ticks = (text: string, min: number) => '`'.repeat(Math.max(min, ...(text.match(/`+/g) ?? []).map(run => run.length + 1)));
function inlineMd(node: Node): string {
  let out = '';
  for (const n of [...node.childNodes]) {
    if (n.nodeType === Node.TEXT_NODE) { out += escapeMd(n.textContent ?? ''); continue; }
    if (n.nodeType !== Node.ELEMENT_NODE) continue;
    const el = n as Element;
    const inner = inlineMd(el);
    const marked = (delimiter: string) => inner.trim()
      ? inner.slice(0, inner.length - inner.trimStart().length) + delimiter + inner.trim() + delimiter + inner.slice(inner.trimEnd().length)
      : inner;
    switch (el.tagName) {
      case 'STRONG': out += marked('**'); break;
      case 'EM': out += marked('_'); break;
      case 'S': out += marked('~~'); break;
      case 'MARK': out += marked('=='); break;
      case 'U': out += `<u>${inner}</u>`; break;
      case 'SUB': out += `<sub>${inner}</sub>`; break;
      case 'SUP': out += `<sup>${inner}</sup>`; break;
      case 'CODE': {
        const text = el.textContent ?? ''; const fence = ticks(text, 1);
        out += fence + (/^`|`$/.test(text) ? ` ${text} ` : text) + fence;
        break;
      }
      case 'UL': case 'OL':
        out += '\n' + [...el.children].map((li, i) => `${el.tagName === 'OL' ? i + 1 + '.' : '-'} ${inlineMd(li).trim()}`).join('\n').replace(/^/gm, '    ');
        break;
      case 'BR': out += '  \n'; break;
      case 'A': out += `[${inner}](${mdTarget(el.getAttribute('href') ?? '')})`; break;
      default: out += inner;
    }
  }
  return out;
}
const mdOf = (html: string) => { const d = document.createElement('div'); d.innerHTML = html; return inlineMd(d).trim(); };

/** The document as Markdown (GitHub flavoured: tables, task lists, `> [!NOTE]` callouts). */
export function toMarkdown(html: string): string {
  const CALLOUT: Record<string, string> = { info: 'NOTE', success: 'TIP', warning: 'WARNING', danger: 'CAUTION', neutral: 'NOTE' };
  return toBlocks(html).map((b) => {
    switch (b.type) {
      case 'paragraph': return mdOf(b.html ?? '');
      case 'heading': return `${'#'.repeat(b.level ?? 2)} ${mdOf(b.html ?? '')}`;
      case 'quote': return mdOf(b.html ?? '').split('\n').map((l) => `> ${l}`).join('\n');
      case 'callout': return [`> [!${CALLOUT[b.tone ?? 'info']}]`, ...mdOf(b.html ?? '').split('\n').map((l) => `> ${l}`)].join('\n');
      case 'list': return (b.items ?? []).map((i, n) => `${b.ordered ? `${n + 1}.` : '-'} ${mdOf(i.html)}`).join('\n');
      case 'checklist': return (b.items ?? []).map((i) => `- [${i.checked ? 'x' : ' '}] ${mdOf(i.html)}`).join('\n');
      case 'code': { const fence = ticks(b.text ?? '', 3); return `${fence}${b.lang ?? ''}\n${(b.text ?? '').replace(/\n$/, '')}\n${fence}`; }
      case 'divider': return '---';
      case 'image': return `![${escapeMd(b.alt ?? '')}](${mdTarget(b.src ?? '')})${b.caption ? `\n_${mdOf(b.caption)}_` : ''}`;
      case 'embed': return `[Video](${b.src})${b.caption ? `\n_${mdOf(b.caption)}_` : ''}`;
      case 'table': {
        const rows = (b.rows ?? []).map((r) => r.map((c) => mdOf(c).replace(/\|/g, '\\|').replace(/\n/g, ' ')));
        if (!rows.length) return '';
        const head = b.header ? rows[0]! : rows[0]!.map(() => '');
        const body = b.header ? rows.slice(1) : rows;
        return [`| ${head.join(' | ')} |`, `| ${head.map(() => '---').join(' | ')} |`, ...body.map((r) => `| ${r.join(' | ')} |`)].join('\n');
      }
      default: return '';
    }
  }).filter(Boolean).join('\n\n');
}

/** Words and minutes of reading (at 230 words a minute) of the document's text. */
export function readingStats(text: string): { words: number; minutes: number } {
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  return { words, minutes: Math.max(1, Math.round(words / 230)) };
}
