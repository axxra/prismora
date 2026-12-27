import { drawnMarks, dropUnseen, endedMarks } from '../drawn-marks';
import { safeUrl } from '../safe-url';
import type { Points } from '../selection';
import { trustedHtml } from '../trusted-html';

/**
 * The document of <pm-editor>: the HTML it may hold, the form it is edited and saved in, places in its text that
 * outlive a document built anew, and its lists. Pure functions on the DOM (no element).
 */

const ALLOWED = new Set(['P', 'BR', 'STRONG', 'B', 'EM', 'I', 'U', 'S', 'H2', 'H3', 'UL', 'OL', 'LI', 'BLOCKQUOTE', 'CODE', 'PRE', 'A']);
const DROP = new Set(['SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED', 'TEMPLATE', 'NOSCRIPT', 'SVG', 'MATH', 'HEAD', 'TITLE', 'META', 'LINK']);
/** The editor's own elements that start a line. */
const BLOCKS = 'p, h2, h3, ul, ol, li, blockquote, pre';
/** The elements of other pages that start a line. The editor has paragraphs for them. */
const FOREIGN = 'address, article, aside, caption, center, dd, details, div, dl, dt, fieldset, figcaption, figure, footer, form, header, legend, main, nav, section, summary, table, tbody, td, tfoot, th, thead, tr';

const BLOCK_NAMES = new Set(BLOCKS.toUpperCase().split(', '));

/** One of these, or a link or formatting around some of them. Asked for every node at every letter, so by name first. */
const isBlock = (node: Node): node is HTMLElement =>
  node instanceof HTMLElement && (BLOCK_NAMES.has(node.tagName) || (!!node.firstElementChild && !!node.querySelector(BLOCKS)));
/** White space of the source, as between two paragraphs: a page does not show it. */
const isBlank = (node: Node) => node instanceof Text && !/[^ \t\r\n\f]/.test(node.data);

/** Loose text and formatting beside blocks goes into paragraphs. */
function wrapLoose(box: HTMLElement): void {
  let line: HTMLElement | undefined;
  for (const node of [...box.childNodes]) {
    if (isBlock(node)) { line = undefined; continue; }
    if (!line) {
      if (isBlank(node)) continue;
      line = document.createElement('p');
      node.before(line);
    }
    line.append(node);
  }
}

/** What the elements around a text of another page say of it. */
interface Look {
  /** The marks it is still to get, and all it has with them. */
  marks: string[];
  has: string[];
}
/** The tags that are a mark, and those that need none inside: a heading is bold already, and a link has its line. */
const MARKS: Record<string, string> = { B: 'STRONG', STRONG: 'STRONG', I: 'EM', EM: 'EM', U: 'U', S: 'S' };
const GIVES: Record<string, string> = { ...MARKS, H2: 'STRONG', H3: 'STRONG', A: 'U' };

/** The look of the text in an element. */
function lookOf(el: Element, around: Look): Look {
  if (!(el instanceof HTMLElement) || !el.hasAttribute('style')) return around;
  const ended = endedMarks(el);
  const goesOn = (mark: string) => !ended.includes(mark);
  const has = around.has.filter(goesOn);
  const drawn = drawnMarks(el).filter((mark) => ALLOWED.has(mark) && !has.includes(mark));
  return { marks: [...around.marks.filter(goesOn), ...drawn], has: [...has, ...drawn] };
}

/** Something inside an element ends this mark. */
const endsIn = (el: Element, mark: string) => [...el.querySelectorAll('[style]')].some((part) => endedMarks(part).includes(mark));

/** Where the next text goes at the end of `to`: into its marks. Those of the text before it go on, and a space opens none. */
function markedEnd(to: HTMLElement, marks: string[], blank: boolean): HTMLElement {
  let at = to;
  for (const mark of marks) {
    const last = at.lastChild;
    if (last instanceof HTMLElement && last.tagName === mark && !BLOCK_NAMES.has(last.firstElementChild?.tagName ?? '')) at = last;
    else if (blank) break;
    else at = at.appendChild(document.createElement(mark));
  }
  return at;
}

/** A table row as one line, its cells kept apart. A row that lays out a page, with whole paragraphs in a cell, is no line. */
function rowLine(row: Element, look?: Look): HTMLElement | undefined {
  const cells = [...row.children];
  if (cells.length < 2 || cells.some((cell) => cell.querySelectorAll(`${BLOCKS}, ${FOREIGN}`).length > 1)) return undefined;
  const line = document.createElement('p');
  for (const cell of cells) {
    const box = document.createElement('div');
    clean(cell, box, look && lookOf(cell, look));
    for (const block of box.querySelectorAll(BLOCKS)) block.replaceWith(...block.childNodes);
    if (cell !== cells[0]) line.append(' | ');
    line.append(...box.childNodes);
  }
  return line;
}

/**
 * Copy the allowed part of `from` into `to`. In text from outside (it has a look) what a style draws is formatting. In
 * the editor's own text it is what a browser leaves of a line that was joined with another one, and goes.
 */
function clean(from: Node, to: HTMLElement, around?: Look): void {
  for (const el of from.childNodes) {
    if (el instanceof Text) {
      const blank = !el.data.trim();
      // A line break right after <pre> is left out by whoever reads the HTML: an empty first line is a <br>, which stays.
      const empty = to.tagName === 'PRE' && !to.firstChild && el.data.startsWith('\n');
      if (empty) to.append(document.createElement('br'));
      markedEnd(to, around?.marks ?? [], blank).append(empty ? el.data.slice(1) : el.data);
      continue;
    }
    if (!(el instanceof Element)) continue;
    const tag = el.tagName.toUpperCase();
    // Chrome and Safari end a copied paragraph with a mark of their own: it is no line break of the text.
    if (DROP.has(tag) || (tag === 'BR' && el.className === 'Apple-interchange-newline')) continue;
    // Common equivalents from other editors and browsers.
    const name = tag === 'H1' ? 'H2' : /^H[4-6]$/.test(tag) ? 'H3' : tag === 'STRIKE' || tag === 'DEL' ? 'S' : tag;
    const look = around && lookOf(el, around);
    const mark = MARKS[name], gives = GIVES[name];
    // Its style takes back what its tag says, as in Google Docs, where a <b> that is not bold is around everything.
    const taken = mark && endedMarks(el).includes(mark);
    // Bold that ends somewhere inside goes around the parts that are bold, and bold in a bold line is a part of it.
    const parted = look && mark && !taken && (look.marks.includes(mark) || endsIn(el, mark));
    if (ALLOWED.has(name) && !taken && !parted) {
      const copy = document.createElement(name.toLowerCase());
      if (name === 'A') {
        const href = (el.getAttribute('href') ?? '').trim();
        if (!safeUrl(href)) { clean(el, to, look); continue; }
        copy.setAttribute('href', href);
        if (/^https?:/i.test(href)) copy.setAttribute('rel', 'noopener noreferrer');
      }
      if (!look) { clean(el, copy); to.append(copy); continue; }
      const marks = look.marks.filter((other) => other !== gives);
      // Marks go around formatting and a link, so that a line has few of them, but never around a block.
      const outer = !marks.length || BLOCK_NAMES.has(name) || el.querySelector(`${BLOCKS}, ${FOREIGN}`) ? [] : marks.filter((other) => !endsIn(el, other));
      clean(el, copy, { marks: marks.filter((other) => !outer.includes(other)), has: gives ? [...look.has, gives] : look.has });
      const blank = !copy.textContent?.trim();
      markedEnd(to, outer, blank).append(copy);
    } else if (el.matches(FOREIGN)) {
      const line = tag === 'TR' ? rowLine(el, look) : undefined;
      const box = document.createElement('div');
      if (line) box.append(line); else { clean(el, box, look); wrapLoose(box); }
      // An empty one still parts what is before it from what is after it.
      if (!box.firstElementChild) box.append(document.createElement('p'));
      to.append(...box.childNodes);
    } else clean(el, to, parted && !look.has.includes(mark) ? { marks: [...look.marks, mark], has: [...look.has, mark] } : look);
  }
}

/** How deep elements stand in each other in a document. Pages come to some 30; a browser reads up to 512. */
const DEEPEST = 64;
/** What stands deeper than any document goes is its text and its line breaks. Cleaning looks at all that is around a text. */
function level(body: HTMLElement): void {
  let row = [...body.children];
  for (let deep = 1; deep < DEEPEST && row.length; deep++) row = row.flatMap((el) => [...el.children]);
  for (const el of row) {
    if (!el.firstElementChild) continue;
    const kept: Node[] = [];
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT, (node) => (DROP.has(node.nodeName.toUpperCase()) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT));
    for (let node = walker.nextNode(); node; node = walker.nextNode()) if (node instanceof Text || node.nodeName === 'BR') kept.push(node);
    el.textContent = '';
    for (const node of kept) el.append(node);
  }
}

function cleaned(input: string, outside = false): HTMLElement {
  const box = document.createElement('div');
  // Without a doctype a browser reads a table into the paragraph before it, as very old pages expect.
  const { body } = new DOMParser().parseFromString(trustedHtml(`<!doctype html><body>${input}</body>`), 'text/html');
  level(body);
  if (outside) dropUnseen(body);
  clean(body, box, outside ? { marks: [], has: [] } : undefined);
  return box;
}

/**
 * Clean HTML until it stays the same. Whoever reads it can see another document than the one that was written: a
 * heading ends the heading it stands in. One that was clean already is looked at once.
 */
function settled(html: string, once: (html: string) => string): string {
  for (let times = 0; times < 5; times++) {
    const next = once(html);
    if (next === html) break;
    html = next;
  }
  return html;
}

/**
 * Reduce HTML to the editor's small set of formatting tags. Everything else is unwrapped (its text is kept, on a line
 * of its own where it had one), dangerous elements are removed with their content, and every attribute is dropped
 * except safe link targets. Bold, italic and a line through or under the text that stand in a style become tags, and text
 * that its page hides (`display: none`, `visibility: hidden`, `hidden`, a font size of 0) is left out.
 */
export const sanitizeRichText = (input: string): string => settled(input, (html) => cleaned(html, true).innerHTML);

/** Give loose text a paragraph, and an empty document a line to type on. */
function complete(box: HTMLElement): void {
  wrapLoose(box);
  if (box.firstElementChild) return;
  const line = document.createElement('p');
  line.append(document.createElement('br'));
  box.replaceChildren(line);
}

/** Blocks that were in their saved form when they were looked at last, with the HTML they had. */
const saved = new WeakMap<Element, string>();

/** The saved form of what an editor shows. Typing changes one block of it: only that one is cleaned again. */
export function savedFormOf(area: HTMLElement): string {
  const changed: [Element, string][] = [];
  let html = '';
  for (const block of area.childNodes) {
    // Loose text and formatting become a line together, so one looks at the whole.
    if (!(block instanceof HTMLElement) || !BLOCK_NAMES.has(block.tagName)) return savedForm(area.innerHTML);
    const own = block.outerHTML;
    if (saved.get(block) !== own) changed.push([block, own]);
    html += own;
  }
  const read = changed.map(([, own]) => own).join('');
  if (!html || (read && savedForm(read) !== read)) return savedForm(html);
  for (const [block, own] of changed) saved.set(block, own);
  return html;
}

/**
 * The form a document is edited and saved in: clean, every text in a block, never without a line. Text typed into an
 * editable area that has no paragraph would need one while the first word is still being written.
 */
export const savedForm = (input: string): string => settled(input, (html) => {
  const box = cleaned(html);
  // A paragraph with nothing in it, not even an empty line: nobody sees it and no caret gets there.
  for (const nothing of box.querySelectorAll('p:empty')) nothing.remove();
  complete(box);
  return box.innerHTML;
});

/** What copied or dropped data adds to a document: its HTML, or its plain text when that holds none. */
export function contentOf(data: DataTransfer): string {
  const rich = cleaned(data.getData('text/html'), true);
  if (rich.textContent?.trim()) {
    // The space beside a block is the layout of the source. Browsers would make lines of it.
    rich.normalize();
    for (const node of [...rich.childNodes]) if (isBlank(node) && [node.previousSibling, node.nextSibling].some((beside) => beside && isBlock(beside))) node.remove();
    return rich.innerHTML;
  }
  return data.getData('text/plain').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/\r?\n/g, '<br>');
}

/* --------------------------------------------------------- Places --------------------------------------------------------- */

/** The point right before a node. */
function before(node: Node): [Node, number] {
  const range = document.createRange();
  range.selectNode(node);
  return [range.startContainer, range.startOffset];
}
const lengthOf = (leaf: Node) => (leaf instanceof Text ? leaf.length : 0);

/**
 * The texts, line breaks and empty blocks of a document in reading order, each with its place: the number of letters
 * before it, where a new line counts as one. The same text has the same places in a paragraph, a heading and a list.
 */
function leaves(root: Node): [leaf: Node, place: number][] {
  const found: [Node, number][] = [];
  let place = 0;
  let newLine = false;
  const visit = (node: Node) => {
    const block = node !== root && isBlock(node);
    const text = node instanceof Text && !(isBlank(node) && [...node.parentElement?.children ?? []].some(isBlock));
    newLine ||= block;
    if (text || node.nodeName === 'BR' || (block && !node.firstChild)) {
      if (newLine && found.length) place++;
      found.push([node, place]);
      place += lengthOf(node);
      newLine = !text;
    } else for (const child of node.childNodes) visit(child);
    newLine ||= block;
  };
  visit(root);
  return found;
}

/** The document as text, with a line for each of its lines. A place is an index in it. */
export function textOf(root: Node): string {
  let text = '';
  for (const [leaf, place] of leaves(root)) text = text.padEnd(place, '\n') + (leaf instanceof Text ? leaf.data.replace(/\s/g, ' ') : '');
  return text;
}

/** The place of a point of the document. */
function placeOf(root: Node, all: ReturnType<typeof leaves>, node: Node, offset: number): number {
  for (let next: Node | null = node.childNodes[offset] ?? null; next; next = next.nextSibling) {
    const after = next;
    const first = all.find(([leaf]) => after.contains(leaf));
    if (first) return first[1];
  }
  const last = all.filter(([leaf]) => node.contains(leaf)).at(-1);
  if (last) return last[1] + (last[0] === node ? Math.min(offset, lengthOf(node)) : lengthOf(last[0]));
  // An element without text, such as a <b> whose letters were deleted, is at the place where it stands.
  return node === root || !node.parentNode ? 0 : placeOf(root, all, ...before(node));
}

export const isCaret = (at: Points): boolean => at.anchor === at.focus && at.anchorOffset === at.focusOffset;

/** Where in the text a selection starts and ends, in the direction it was made. */
export type Places = readonly [anchor: number, focus: number];

export function placesOf(root: Node, at: Points): Places {
  const all = leaves(root);
  const anchor = placeOf(root, all, at.anchor, at.anchorOffset);
  return [anchor, isCaret(at) ? anchor : placeOf(root, all, at.focus, at.focusOffset)];
}

/** The point at a place. Where two texts of a line meet that is the end of the first, or with `forward` the start of the second. */
function pointAt(root: Node, place: number, forward: boolean): [node: Node, offset: number] {
  let point: [Node, number] = [root, 0];
  for (const [leaf, at] of leaves(root)) {
    if (at > place) break;
    const end = at + lengthOf(leaf);
    point = leaf.nodeName === 'BR' ? before(leaf) : [leaf, Math.min(place, end) - at];
    if (place < end || (place === end && !forward)) break;
  }
  return point;
}

export function pointsAt(root: Node, [from, to]: Places): Points {
  const [anchor, anchorOffset] = pointAt(root, from, from < to);
  const [focus, focusOffset] = pointAt(root, to, to < from);
  return { anchor, anchorOffset, focus, focusOffset };
}

/** Where a place of the text `was` is in the text `is`: held by what is the same before it, or after it. */
export function carry(place: number, was: string, is: string): number {
  if (is.startsWith(was.slice(0, place))) return place;
  return is.endsWith(was.slice(place)) ? is.length - was.length + place : Math.min(place, is.length);
}

/* ---------------------------------------------------------- Lists ---------------------------------------------------------- */

/** The nearest of these elements around a node, inside the document. */
export function closest(root: HTMLElement, node: Node, kinds: string): HTMLElement | null {
  const found = (node instanceof Element ? node : node.parentElement)?.closest<HTMLElement>(kinds);
  return found && root.contains(found) ? found : null;
}

/** The `<br>` that holds the empty line around a node open. */
export function lineHolder(root: HTMLElement, node: Node): ChildNode | null | undefined {
  const line = closest(root, node, BLOCKS);
  return line?.firstChild === line?.lastChild && line?.firstChild?.nodeName === 'BR' ? line.firstChild : null;
}

/** End a paragraph at each line break between two chosen lines, or beside one: the other lines stay together. */
function partLines(root: HTMLElement, start: number, end: number): void {
  const all = leaves(root);
  for (const [i, [leaf, place]] of all.entries()) {
    const previous = all[i - 1]?.[0], next = all[i + 1]?.[0];
    const block = closest(root, leaf, BLOCKS);
    if (leaf.nodeName !== 'BR' || !next || !block || place < start - 1 || place > end || closest(root, next, BLOCKS) !== block || closest(root, leaf, 'li')) continue;
    const range = document.createRange();
    range.selectNodeContents(block);
    range.setStartAfter(leaf);
    const rest = document.createElement(block.localName);
    rest.append(range.extractContents());
    block.after(rest);
    // The end of the paragraph is the break now. An empty line keeps its own: the line is made of it.
    if (leaf instanceof Element && previous && block.contains(previous) && lengthOf(previous)) leaf.remove();
  }
}

/** Put an item into a list of its own. The items before and after it stay in theirs. */
function setApart(item: HTMLElement, list: HTMLElement): HTMLElement {
  const alone = document.createElement(list.localName), rest = document.createElement(list.localName);
  while (item.nextSibling) rest.append(item.nextSibling);
  list.after(alone, rest);
  alone.append(item);
  for (const part of [list, rest]) if (!part.firstElementChild) part.remove();
  return alone;
}

/** Make a line an item of a list, together with a list of the same kind right before or after it. */
function toItem(line: HTMLElement, list: HTMLElement | null, kind: 'ul' | 'ol'): void {
  if (list?.localName === kind) return;
  const next = document.createElement(kind);
  if (list) {
    setApart(line, list).replaceWith(next);
    next.append(line);
  } else {
    const item = document.createElement('li');
    item.append(...line.childNodes);
    line.replaceWith(next);
    next.append(item);
  }
  const above = next.previousElementSibling, below = next.nextElementSibling;
  if (above?.localName === kind) { next.prepend(...above.childNodes); above.remove(); }
  if (below?.localName === kind) { next.append(...below.childNodes); below.remove(); }
}

/** Make an item a paragraph. A list inside it goes on after the paragraph. */
function toParagraph(item: HTMLElement, list: HTMLElement): void {
  const alone = setApart(item, list);
  complete(item);
  alone.replaceWith(...item.childNodes);
}

/**
 * Make the lines between two places items of a list, or paragraphs when all of them are items of such a list already.
 * Without a kind they leave the list they are in. The other lines stay what they are, and so does the text.
 */
export function setList(root: HTMLElement, from: number, to: number, kind?: 'ul' | 'ol'): void {
  const text = textOf(root);
  // A selection up to the start of a line does not hold anything of that line.
  const until = to > from && text[to - 1] === '\n' ? to - 1 : to;
  const start = text.slice(0, from).lastIndexOf('\n') + 1;
  const end = `${text}\n`.indexOf('\n', until);
  if (kind) partLines(root, start, end);
  const lines = new Set<HTMLElement>();
  for (const [leaf, place] of leaves(root)) {
    const line = place < start || place > end ? null : closest(root, leaf, 'li') ?? closest(root, leaf, BLOCKS);
    if (line) lines.add(line);
  }
  const listOf = (line: HTMLElement) => (line.matches('ul > li, ol > li') ? line.parentElement : null);
  const off = !kind || [...lines].every((line) => listOf(line)?.localName === kind);
  for (const line of lines) {
    const list = listOf(line);
    if (!off) toItem(line, list, kind); else if (list) toParagraph(line, list);
  }
}
