import { drawnMarks, dropUnseen, endedMarks } from '../drawn-marks';
import { safeUrl } from '../safe-url';
import { trustedHtml } from '../trusted-html';
import { codeText } from './code';
import { pictureUrl } from './pictures';
import { isBlock, isEmptyLine, tagOf } from './tags';

/**
 * The HTML <pm-block-editor> keeps: the blocks and marks it knows, and the text, the lines and the pictures of
 * everything else. Pure functions on the DOM (no element), so they run in tests and on a page that only shows saved
 * content.
 */

export const TONES = ['info', 'success', 'warning', 'danger', 'neutral'] as const;
export const WIDTHS = ['normal', 'wide', 'full'] as const;
const MARKS = new Set(['STRONG', 'EM', 'U', 'S', 'CODE', 'MARK', 'A', 'SUB', 'SUP']);
/** Left out with all that is in them: the first say nothing to a reader, the others are named in the console. */
const UNSEEN = new Set(['SCRIPT', 'STYLE', 'TEMPLATE', 'NOSCRIPT', 'HEAD', 'TITLE', 'META', 'LINK']);
const LEFT_OUT = new Set(['OBJECT', 'EMBED', 'SVG', 'MATH', 'CANVAS', 'VIDEO', 'AUDIO', 'BUTTON', 'INPUT', 'SELECT', 'TEXTAREA']);

/** HTML as a document of its own: nothing in it runs or loads. */
export const parse = (html: string): HTMLElement => new DOMParser().parseFromString(trustedHtml(`<body>${html}</body>`), 'text/html').body;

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

const attr = (el: Element, name: string) => (el.getAttribute(name) ?? '').trim();
const styleOf = (el: Element): Partial<CSSStyleDeclaration> => (el instanceof HTMLElement ? el.style : {});
const videoIn = (el: Element) => (el.nodeName === 'IFRAME' ? embedUrl(attr(el, 'src')) : undefined);
/** How many rows or columns a cell covers, when it is more than one. HTML stops at 1000 columns. */
const spanOf = (cell: Element, name: string) => { const n = Number(attr(cell, name)); return Number.isInteger(n) && n > 1 && n <= 1000 ? String(n) : undefined; };

/** The marks an element puts on its text: its own, if its style does not take it back, and what its style draws. */
function marksOf(el: Element, ended: string[]): string[] {
  const tag = tagOf(el);
  const own = MARKS.has(tag) && !ended.includes(tag) && (tag !== 'A' || safeUrl(attr(el, 'href')));
  return [...new Set([...(own ? [tag] : []), ...drawnMarks(el)])];
}

/** Whether an item is ticked, if it has a box: the editor's own, a checkbox (Markdown, WordPress) or the role (Google Docs). */
function tickOf(li: Element): boolean | undefined {
  const box = li.querySelector<HTMLInputElement>('input[type="checkbox" i]');
  if (box?.closest('li') === li) return box.checked;
  const said = li.getAttribute('data-checked') ?? (li.getAttribute('role') === 'checkbox' ? li.getAttribute('aria-checked') : null);
  return said === null ? undefined : said === 'true';
}

/** A figure is one picture or video with its caption. Around anything else (a table, two pictures) it is a wrapper. */
function isPicture(figure: Element): boolean {
  const words = (el: Element | null) => (el?.textContent ?? '').replace(/\s+/g, '');
  const seen = [...figure.querySelectorAll('img, iframe')].filter((el) => (el.nodeName === 'IMG' ? pictureUrl(attr(el, 'src')) : videoIn(el)));
  return seen.length === 1 && words(figure) === words(figure.querySelector('figcaption'));
}

/** Writes the parts of a document the editor keeps into a clean one, line by line. */
class Writer {
  readonly out: HTMLElement;
  /** The blocks written, without the paragraphs made for loose text. */
  blocks = 0;
  /** What was left out: its kind, and what to call it. */
  readonly lost = new Map<string, string>();
  #doc: Document;
  /** The marks around the text at hand, each with the element it was last opened as. `block`: a block draws it on its lines. */
  #marks: { tag: string; make: () => HTMLElement; block: boolean; at?: HTMLElement }[] = [];
  /** The block being written. Between the blocks of the document there is none, or a paragraph for loose text. */
  #block: HTMLElement | undefined;
  #inside = false;
  /** Something stands on its last line; and what comes next belongs on a line of its own. */
  #open = false;
  #due = false;

  constructor(doc: Document) { this.#doc = doc; this.out = doc.createElement('div'); }

  walk(nodes: Iterable<Node>) {
    for (const node of nodes) {
      if (node instanceof Element) { this.#element(node); continue; }
      if (node.nodeType !== Node.TEXT_NODE) continue;
      const text = node.nodeValue ?? '';
      // White space between two blocks, at the start of a line and between the parts of a figure is the layout of the source.
      const seen = (this.#block ? /[^ \t\r\n\f]/ : /\S/).test(text);
      if (seen || (this.#open && !this.#due && this.#block?.tagName !== 'FIGURE')) this.#put(this.#doc.createTextNode(text));
    }
  }

  #make(tag: string, attrs: Record<string, string | undefined> = {}, from?: Element): HTMLElement {
    const el = this.#doc.createElement(tag);
    const align = from ? (styleOf(from).textAlign || attr(from, 'align') || attr(from, 'data-align')).toLowerCase() : '';
    const style = /^(?:center|right|justify|end)$/.test(align) ? `text-align: ${align}` : undefined;
    for (const [name, value] of Object.entries({ ...attrs, style })) if (value !== undefined) el.setAttribute(name, value);
    return el;
  }

  /** The edge of a block: after it comes the next one or, in a block, the next line. */
  #edge() {
    if (this.#inside) this.#due ||= this.#open;
    else { this.#block = undefined; this.#open = this.#due = false; }
  }

  /** A block of its own, in the document or in the block being written (a list in a list item). */
  #place(el: HTMLElement) {
    if (!this.#inside) { this.#block = undefined; this.blocks++; }
    (this.#block ?? this.out).append(el);
    this.#open = this.#due = false;
  }

  /** Text, a picture or a <br> on the line being written, in its marks: a mark is opened only for what shows it. */
  #put(node: Node) {
    const seen = node.nodeName !== 'BR';
    this.#block ??= this.out.appendChild(this.#make('p'));
    if (this.#due) this.#block.append(this.#make('br'));
    let at = this.#block;
    for (const mark of this.#marks) {
      if (!mark.at || mark.at !== at.lastChild) { if (!seen) break; mark.at = at.appendChild(mark.make()); }
      at = mark.at;
    }
    at.append(node);
    this.#open = seen;
    this.#due = false;
  }

  /** Write into one block: a block in it is a line. */
  into(to: HTMLElement, from: Iterable<Node>): HTMLElement {
    const outer = [this.#block, this.#inside, this.#open, this.#due] as const;
    [this.#block, this.#inside, this.#open, this.#due] = [to, true, false, false];
    this.walk(from);
    [this.#block, this.#inside, this.#open, this.#due] = outer;
    return to;
  }

  /** Write an element in the marks around it and its own. A heading and the head of a column are bold already. */
  #within(el: Element, write: VoidFunction) {
    if (!el.firstChild) { write(); return; }
    const outer = this.#marks;
    const ended = endedMarks(el), block = isBlock(el);
    const goesOn = this.#marks.filter(({ tag }) => !ended.includes(tag));
    const href = attr(el, 'href');
    const link = { href, rel: /^https?:/i.test(href) ? 'noopener noreferrer' : undefined };
    const own = marksOf(el, ended).filter((mark) => !goesOn.some(({ tag }) => tag === mark));
    this.#marks = [...goesOn, ...own.map((tag) => ({ tag, block, make: () => this.#make(tag, tag === 'A' ? link : {}) }))];
    if (/^(?:H\d|TH)$/.test(el.tagName)) this.#marks = this.#marks.filter((mark) => !mark.block || mark.tag !== 'STRONG');
    write();
    this.#marks = outer;
  }

  #element(el: Element) { this.#within(el, () => this.#write(el)); }

  #write(el: Element) {
    const name = el.nodeName.toUpperCase();
    const tag = tagOf(el);
    if (UNSEEN.has(name)) return;
    if (LEFT_OUT.has(name)) { this.#leaveOut(el, name); return; }
    if (tag === 'BR') {
      // Chrome and Safari end a copied paragraph with this one: it says that the selection went on past the paragraph.
      if (el.className !== 'Apple-interchange-newline') this.#put(this.#make('br'));
    } else if (tag === 'IMG') this.#picture(el);
    else if (tag === 'IFRAME') this.#video(el);
    else if (!isBlock(el)) this.walk(el.childNodes);
    else if (tag === 'HR') { if (this.#inside) this.#edge(); else this.#place(this.#make('hr')); }
    else if (tag === 'UL' || tag === 'OL') { const list = this.#list(el); if (list.firstChild) this.#place(list); }
    else if (tag === 'PRE') {
      const lang = attr(el, 'data-lang') || (/\blang(?:uage)?-([\w+-]+)/.exec(`${el.className} ${el.querySelector('code')?.className}`)?.[1] ?? '');
      // A code block is its text, line by line: no marks inside.
      const pre = this.#make('pre', { 'data-lang': /^[\w+-]{1,20}$/.test(lang) ? lang.toLowerCase() : undefined });
      pre.appendChild(this.#make('code')).textContent = codeText(el);
      this.#place(pre);
    } else if (el instanceof HTMLTableElement) this.#table(el);
    else this.#text(el, name, tag);
  }

  #leaveOut(el: Element, name: string) {
    if (name === 'VIDEO' || name === 'AUDIO') {
      // What the editor cannot play stays within reach.
      const href = safeUrl(attr(el, 'src') || el.querySelector('source')?.getAttribute('src'));
      if (href) { this.#edge(); this.walk([Object.assign(this.#make('a', { href }), { textContent: href })]); this.#edge(); }
    }
    // The box of a checklist item is read with its list.
    if (!/^(?:checkbox|hidden)$/i.test(attr(el, 'type'))) this.lost.set(name, name.toLowerCase());
  }

  #text(el: Element, name: string, tag: string) {
    if (name === 'FIGCAPTION' && this.#block?.tagName === 'FIGURE') {
      const caption = this.into(this.#make('figcaption'), el.childNodes);
      if (caption.textContent?.trim() || caption.querySelector('img')) this.#block.append(caption);
      return;
    }
    // In a block a block is a line. A wrapper of blocks (a <div> around paragraphs) is unwrapped.
    const wraps = tag === 'P' ? [...el.querySelectorAll('*')].some((e) => isBlock(e) || videoIn(e)) : tag === 'FIGURE' && !isPicture(el);
    if (this.#inside || wraps) { this.#edge(); this.walk(el.childNodes); this.#edge(); return; }
    const figure = tag === 'FIGURE';
    const made = this.into(this.#make(tag, {
      'data-tone': tag === 'ASIDE' ? TONES.find((t) => t === attr(el, 'data-tone')) ?? 'info' : undefined,
      'data-width': figure ? WIDTHS.find((w) => w !== 'normal' && w === attr(el, 'data-width')) : undefined,
      'data-embed': figure && el.querySelector('iframe') ? '' : undefined,
    }, el), el.childNodes);
    // An empty paragraph is a line of the document; an empty wrapper is nothing.
    if (made.firstChild || name === tag) this.#place(made); else this.#edge();
  }

  #list(el: Element): HTMLElement {
    const ticks = el.hasAttribute('data-checklist') || [...el.children].some((li) => tickOf(li) !== undefined);
    const start = attr(el, 'start');
    const list = this.#make(ticks ? 'ul' : tagOf(el), { 'data-checklist': ticks ? '' : undefined });
    if (list.tagName === 'OL' && /^-?\d{1,9}$/.test(start) && Number(start) !== 1) list.setAttribute('start', start);
    for (const child of el.childNodes) {
      if (child instanceof Element && /^[UO]L$/.test(tagOf(child))) {
        // A list straight in a list (Google Docs, older editors) belongs to the item before it.
        this.#within(child, () => {
          const inner = this.#list(child);
          if (inner.firstChild) (list.lastElementChild ?? list.appendChild(this.#make('li'))).append(inner);
        });
        continue;
      }
      const item = child instanceof Element && child.nodeName === 'LI' ? child : undefined;
      const li = this.#make('li', { 'data-checked': ticks && item && tickOf(item) ? 'true' : undefined }, item);
      if (item) this.#within(item, () => this.into(li, item.childNodes)); else this.into(li, [child]);
      const first = li.firstChild;
      if (!first && !item) continue;
      // The space between a checkbox and its text.
      if (ticks && first?.nodeType === Node.TEXT_NODE) first.nodeValue = (first.nodeValue ?? '').replace(/^[ \t\r\n\f]+/, '');
      list.append(li);
    }
    return list;
  }

  #table(el: HTMLTableElement) {
    if (el.caption) this.#element(el.caption);
    const table = this.#make('table');
    for (const part of [el.tHead, ...el.tBodies, el.tFoot]) {
      if (!part?.rows.length) continue;
      const rows = table.appendChild(this.#make(part === el.tHead ? 'thead' : 'tbody'));
      this.#within(part, () => { for (const row of part.rows) this.#within(row, () => this.#row(row, rows)); });
    }
    if (table.firstChild) this.#place(table);
  }

  #row(row: HTMLTableRowElement, rows: HTMLElement) {
    const tr = rows.appendChild(this.#make('tr'));
    for (const cell of row.cells) {
      const made = tr.appendChild(this.#make(cell.tagName, { colspan: spanOf(cell, 'colspan'), rowspan: spanOf(cell, 'rowspan') }, cell));
      this.#within(cell, () => this.into(made, cell.childNodes));
    }
  }

  #picture(el: Element) {
    const from = attr(el, 'src');
    const src = pictureUrl(from);
    // Google Docs copies the box of a checklist item as a picture.
    if (attr(el, 'aria-roledescription') === 'checkbox') return;
    if (!src) { if (from) this.lost.set('IMG', `img (${from.slice(0, 60)})`); return; }
    const img = this.#make('img', { src, alt: attr(el, 'alt') });
    // A picture on its own between two blocks is a block; in a line it stays there.
    if (this.#block || this.#marks.some((mark) => !mark.block)) { this.#put(img); return; }
    const figure = this.#make('figure');
    figure.append(img);
    this.#place(figure);
  }

  #video(el: Element) {
    const src = videoIn(el);
    if (!src) { this.lost.set('IFRAME', `iframe (${attr(el, 'src').slice(0, 60)})`); return; }
    const frame = this.#make('iframe', {
      src, title: attr(el, 'title') || 'Video', loading: 'lazy', allowfullscreen: '',
      referrerpolicy: 'strict-origin-when-cross-origin', allow: 'encrypted-media; picture-in-picture; fullscreen',
    });
    if (this.#inside) { this.#put(frame); return; }
    const figure = this.#make('figure', { 'data-embed': '' });
    figure.append(frame);
    this.#place(figure);
  }
}

/** Kinds of things already named in the console: each is said once on a page. */
const named = new Set<string>();

function write(input: string, how: (writer: Writer, nodes: Iterable<Node>) => void): Writer {
  const body = parse(input);
  dropUnseen(body);
  const writer = new Writer(body.ownerDocument);
  how(writer, body.childNodes);
  const lost = [...writer.lost].filter(([kind]) => !named.has(kind));
  for (const [kind] of lost) named.add(kind);
  if (lost.length) console.warn(`Prismora: <pm-block-editor> left out what it cannot keep: ${lost.map(([, what]) => what).join(', ')}.`);
  return writer;
}

/**
 * Reduce HTML to the blocks and marks the editor knows. Unknown wrappers are unwrapped (their text and its lines kept),
 * dangerous elements go with their content, and attributes are dropped except: link targets, image sources and text,
 * text alignment, the width of a figure, the tone of a callout, a code block's language, a checklist's ticks, the first
 * number of a list, joined table cells, and the player address of a YouTube or Vimeo video. What cannot be kept is
 * named in the console. Sanitise again on the server before storing or showing it.
 */
export function sanitizeBlocks(input: string, inlinePaste = false): string {
  const { out, blocks } = write(input, (writer, nodes) => writer.walk(nodes));
  // Words copied out of a line go back into a line.
  return inlinePaste && !blocks ? out.firstElementChild?.innerHTML ?? '' : out.innerHTML;
}
/** HTML as the lines of one block: for an item, a cell or a caption, which hold no paragraphs and headings. */
export const sanitizeLines = (input: string): string => write(input, (writer, nodes) => writer.into(writer.out, nodes)).out.innerHTML;

/** A part of a document as clean HTML, and the same without the empty lines at its end. */
interface Written { html: string; end: string }
/** An empty page to write in: no picture and no video is loaded there. */
let page: Document | undefined;
function writeNodes(nodes: Iterable<Node>): Written {
  const writer = new Writer(page ??= document.implementation.createHTMLDocument(''));
  writer.walk(nodes);
  const { out } = writer;
  const html = out.innerHTML;
  const lines = out.children.length;
  for (let last = out.lastElementChild; last && isEmptyLine(last); last = out.lastElementChild) last.remove();
  return { html, end: out.children.length === lines ? html : out.innerHTML };
}
/** What each block was written as last, and from what: a letter changes one block, and the others are not written again. */
const written = new WeakMap<Element, Written & { from: string }>();
function writeBlock(block: Element): Written {
  const from = block.outerHTML;
  const last = written.get(block);
  if (last?.from === from) return last;
  const now = { from, ...writeNodes([block]) };
  written.set(block, now);
  return now;
}

/** The document in the editor as clean HTML: written from what is on the page, without what is there for editing only. */
export function writeHtml(root: Element): string {
  const nodes = [...root.childNodes];
  // Loose words between two blocks are written together with what is beside them.
  const parts = nodes.every((n): n is Element => n instanceof Element && isBlock(n)) ? nodes.map(writeBlock) : [writeNodes(nodes)];
  // The empty line kept at the end for the caret is not content.
  const last = parts.map(({ end }) => !!end).lastIndexOf(true);
  return parts.slice(0, last + 1).map(({ html, end }, i) => (i < last ? html : end)).join('');
}

/** Words and minutes of reading (at 230 words a minute) of the document's text. */
export function readingStats(text: string): { words: number; minutes: number } {
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) ?? []).length;
  return { words, minutes: Math.max(1, Math.round(words / 230)) };
}
