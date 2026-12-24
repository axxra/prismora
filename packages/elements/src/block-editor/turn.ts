import { codeText } from './code';
import { emptyLine, isList, isNested, listKind, newList } from './tags';

/** Turning blocks into another kind: the words, the pictures and what is nested stay, only the elements around them change. */

const TAGS: Record<string, string> = { p: 'p', h1: 'h1', h2: 'h2', h3: 'h3', h4: 'h4', quote: 'blockquote', callout: 'aside' };
const make = (tag: string) => document.createElement(tag);

const itemsOf = (list: Element) => [...list.querySelectorAll<HTMLElement>(':scope > li')];

/** What is in a block, in order: runs of text, and the lists, code and tables between them. */
function pieces(from: Element): (HTMLElement | Node[])[] {
  const list: (HTMLElement | Node[])[] = [];
  let run: Node[] | undefined;
  for (const n of [...from.childNodes]) {
    if (isNested(n)) { list.push(n); run = undefined; }
    else if (run) run.push(n);
    else if (n.nodeType !== Node.TEXT_NODE || n.nodeValue?.trim()) list.push(run = [n]);
  }
  return list;
}

function line(tag: string, nodes: Node[], align = '', tone?: string | null): HTMLElement {
  const block = make(tag);
  block.append(...(nodes.length ? nodes : [make('br')]));
  if (align) block.style.textAlign = align;
  if (tag === 'aside') block.setAttribute('data-tone', tone ?? 'info');
  return block;
}

/** The lines of code as text: a <br> between two, and spaces that a paragraph would swallow kept. */
const codeLines = (pre: Element) => codeText(pre).replace(/\n$/, '').split('\n').map((l) => l.replace(/^[ \t]+| {2,}/g, (s) => '\u00a0'.repeat(s.length)));

/** A block as text blocks: one for each line of a list, and what a paragraph cannot hold (the code in an item) after it. */
function toText(block: HTMLElement, tag: string): HTMLElement[] {
  const tone = block.getAttribute('data-tone');
  const align = block.style.textAlign;
  if (block.tagName === 'PRE') return [line(tag, codeLines(block).flatMap((l, i) => [...(i ? [make('br')] : []), document.createTextNode(l)]))];
  const lines = (from: HTMLElement): HTMLElement[] => itemsOf(from).flatMap((li) => pieces(li).flatMap((p) => (Array.isArray(p) ? line(tag, p, li.style.textAlign) : isList(p) ? lines(p) : p)));
  const made = isList(block) ? lines(block)
    // A quote holds all that a callout does; in a paragraph or a heading there is only text.
    : tag === 'blockquote' || tag === 'aside' ? [line(tag, [...block.childNodes], align, tone)]
      : pieces(block).map((p) => (Array.isArray(p) ? line(tag, p, align) : p));
  return made.length ? made : [line(tag, [])];
}

function toCode(blocks: HTMLElement[]): HTMLElement[] {
  const pre = make('pre');
  const lang = blocks.every((b) => b.tagName === 'PRE') && blocks[0]?.getAttribute('data-lang');
  if (lang) pre.setAttribute('data-lang', lang);
  pre.appendChild(make('code')).textContent = blocks.map((b) => codeText(b, b.tagName !== 'PRE')).join('\n');
  // Code holds no pictures: they follow it.
  return [pre, ...blocks.flatMap((b) => [...b.querySelectorAll('img, iframe')]).map((picture) => {
    const figure = make('figure');
    const link = picture.closest('a')?.cloneNode();
    figure.toggleAttribute('data-embed', picture.tagName === 'IFRAME');
    link?.appendChild(picture);
    figure.append(link ?? picture);
    return figure;
  })];
}

function relist(list: HTMLElement, kind: string): HTMLElement {
  const made = newList(kind);
  made.append(...list.childNodes);
  if (kind !== 'check') for (const li of made.children) li.removeAttribute('data-checked');
  return made;
}
/** One list of all the blocks. A list keeps what is nested in it: lists of its own kind change with it, others stay. */
function toList(blocks: HTMLElement[], kind: string): HTMLElement {
  const list = newList(kind);
  for (const block of blocks) {
    if (isList(block)) {
      const from = listKind(block);
      for (const inner of block.querySelectorAll<HTMLElement>('ul, ol')) if (listKind(inner) === from) inner.replaceWith(relist(inner, kind));
      list.append(...relist(block, kind).childNodes);
    } else if (block.tagName === 'PRE') list.append(...codeLines(block).map((l) => line('li', l ? [document.createTextNode(l)] : [])));
    else list.append(line('li', [...block.childNodes], block.style.textAlign));
  }
  return list;
}

/** Turn text blocks into another kind and give the new ones. Blocks side by side become one list, or one block of code. */
export function turnInto(blocks: HTMLElement[], kind: string): HTMLElement[] {
  const groups: HTMLElement[][] = [];
  for (const block of blocks) {
    const last = groups.at(-1);
    if (last && last.at(-1)?.nextElementSibling === block) last.push(block); else groups.push([block]);
  }
  return groups.flatMap((group) => {
    // The new blocks go where the first one is; a mark holds the place while the old ones are taken apart.
    const at = document.createComment('');
    group[0]?.before(at);
    const made = kind === 'code' ? toCode(group) : TAGS[kind] ? group.flatMap((b) => toText(b, TAGS[kind] ?? 'p')) : [toList(group, kind)];
    at.replaceWith(...made);
    for (const block of group) block.remove();
    return made;
  });
}

/** Take an item out of its list, as text in its place, and give what it became. What is nested in the item stays a list. */
export function liftItem(li: HTMLElement): HTMLElement[] {
  const from = li.parentElement;
  if (!from) return [];
  const before = itemsOf(from).indexOf(li);
  const list = before ? newList(listKind(from)) : from;
  if (before) { list.append(...itemsOf(from).slice(before)); from.after(list); }
  const made = pieces(li).map((p) => (Array.isArray(p) ? line('p', p, li.style.textAlign) : p));
  if (!made.length) made.push(emptyLine());
  li.remove();
  list.before(...made);
  // Items nested in it come before the ones after it, in one list.
  const last = made.at(-1);
  if (last && isList(last) && listKind(last) === listKind(list)) { list.prepend(...last.childNodes); last.remove(); }
  if (!list.firstElementChild) list.remove();
  return made;
}
