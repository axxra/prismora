import { linesOf } from './code';
import { LINES } from './tags';

/** The caret and the selection in the document of the editor. */

export interface Saved { a: Node; ao: number; f: Node; fo: number }
type Point = [node: Node, offset: number];

const lengthOf = (n: Node) => (n instanceof CharacterData ? n.length : n.childNodes.length);
export const elementAt = (n: Node | null | undefined): Element | null | undefined => (n instanceof Element ? n : n?.parentElement);

/** Documents being built: nothing in them is selected yet, and asking has the browser lay the page out. */
export const building = new WeakSet<Element>();
/** The selection, when both its ends are in the document. */
export function selectionIn(root: Element): Saved | null {
  const s = building.has(root) ? null : document.getSelection();
  if (!s?.anchorNode || !s.focusNode || !root.contains(s.anchorNode) || !root.contains(s.focusNode)) return null;
  return { a: s.anchorNode, ao: s.anchorOffset, f: s.focusNode, fo: s.focusOffset };
}
export const isSame = (s: Saved | null, t: Saved | null): boolean => !!s && !!t && s.a === t.a && s.ao === t.ao && s.f === t.f && s.fo === t.fo;
/** Select the same again, where it is still in the document. False when it is not. */
export function restore(root: Element, s: Saved | null): boolean {
  if (!s || !root.contains(s.a) || !root.contains(s.f)) return false;
  // Setting what is set already would end a composition, and forget a mark that waits for the next letter.
  if (!isSame(s, selectionIn(root))) document.getSelection()?.setBaseAndExtent(s.a, Math.min(s.ao, lengthOf(s.a)), s.f, Math.min(s.fo, lengthOf(s.f)));
  return true;
}
/** The first node something is selected in. A word selected with the mouse can begin at the end of the text before it. */
export function firstIn(range: Range): Node {
  const { startContainer: node, startOffset: at } = range;
  if (range.collapsed) return node;
  if (!(node instanceof Text)) return node.childNodes[at] ?? node;
  const texts = document.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  texts.currentNode = node;
  return (at === node.length && texts.nextNode()) || node;
}
/** The first or the last line in a block that holds several: an item, a cell, the code of a code block. */
const lineIn = (block: Element, end: boolean) => { const all = block.querySelectorAll('li, td, th, pre > code'); return all[end ? all.length - 1 : 0] ?? block; };
export const caretToStart = (block: Element): void => { document.getSelection()?.collapse(lineIn(block, false), 0); };
export function caretToEnd(block: Element): void {
  const line = lineIn(block, true);
  // The <br> that ends a line comes after the caret.
  document.getSelection()?.collapse(line, line.childNodes.length - (line.lastChild?.nodeName === 'BR' ? 1 : 0));
}
/** The place a number of characters into the text of a block. */
export function pointIn(block: Element, characters: number): Point | undefined {
  const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
  let left = characters;
  for (let t = texts.nextNode(); t; t = texts.nextNode()) {
    const length = lengthOf(t);
    if (left <= length) return [t, left];
    left -= length;
  }
  return undefined;
}

/**
 * A selection as child indexes from the root: it can be put into the same document built again (undo). Built again, a
 * text is one node, so the ones that stand side by side now count as one.
 */
export function pathOf(root: Element): number[][] | null {
  const s = selectionIn(root);
  const index = (siblings: Node[]) => siblings.filter((n, i) => !(n instanceof Text && siblings[i - 1] instanceof Text)).length;
  const to = (node: Node, offset: number) => {
    let at = node instanceof Text ? offset : index([...node.childNodes].slice(0, offset));
    for (let p = node.previousSibling; node instanceof Text && p instanceof Text; p = p.previousSibling) at += p.length;
    const path = [at];
    for (let n = node; n !== root && n.parentNode; n = n.parentNode) {
      let i = 0;
      for (let p: Node | null = n; p?.previousSibling; p = p.previousSibling) if (!(p instanceof Text && p.previousSibling instanceof Text)) i++;
      path.unshift(i);
    }
    return path;
  };
  return s && [to(s.a, s.ao), to(s.f, s.fo)];
}
export function fromPath(root: Element, path: number[][] | null): void {
  const at = (steps: number[] = []): Point => { let n: Node = root; for (const i of steps.slice(0, -1)) n = n.childNodes[i] ?? n; return [n, steps.at(-1) ?? 0]; };
  if (!path) return;
  // A block that was not built again can still hold its text in several nodes.
  root.normalize();
  const [[a, ao], [f, fo]] = [at(path[0]), at(path[1])];
  restore(root, { a, ao, f, fo });
}

/** What stands between an edge of a block and the selection. */
function upTo(block: Node, end: boolean): Range {
  const range = document.createRange();
  range.selectNodeContents(block);
  const at = document.getSelection()?.getRangeAt(0);
  if (at && end) range.setStart(at.endContainer, at.endOffset); else if (at) range.setEnd(at.startContainer, at.startOffset);
  return range;
}
/** The text of a block up to the start of the selection. */
export const textBefore = (block: Node): string => upTo(block, false).toString();
/** Nothing stands between the caret and an edge of the block. The <br> that ends a line is nothing. */
export function atEdge(block: Node, end: boolean): boolean {
  const part = upTo(block, end).cloneContents();
  const lines = part.querySelectorAll('br').length;
  return !part.textContent && !part.querySelector('img, iframe') && lines <= (end ? 1 : 0);
}

/** Where the caret stands in the window. A browser gives none for a caret on an empty line, some give none at all. */
function caretBox(range: Range): DOMRect | undefined {
  const { startContainer: node, startOffset: at } = range;
  const own = range.getClientRects()[0];
  if (own?.height) return own;
  if (!(node instanceof Text) || !node.length) return elementAt(node.childNodes[at] ?? node)?.getBoundingClientRect();
  const letter = document.createRange();
  letter.setStart(node, at && at - 1);
  letter.setEnd(node, at || 1);
  return letter.getBoundingClientRect();
}
/** The caret is on the first or on the last line of a block, as it is drawn. */
export function onEdgeLine(block: Element, end: boolean): boolean {
  const selection = document.getSelection();
  const caret = selection?.rangeCount ? caretBox(selection.getRangeAt(0)) : undefined;
  if (!caret) return false;
  const all = document.createRange();
  all.selectNodeContents(block);
  const lines = [...all.getClientRects()].filter((line) => line.height);
  const middle = caret.top + caret.height / 2;
  return lines.every((line) => (end ? line.top <= middle : line.bottom >= middle));
}

/** A place counted in letters, not in spaces: it finds the same letters when they stand in other elements. */
interface Spot { letters: number; start: boolean; spaces: number }
function spotOf(from: Node, node: Node, offset: number): Spot {
  const range = document.createRange();
  range.setStart(from, 0);
  range.setEnd(node, offset);
  const letters = range.toString().replace(/\s/g, '').length;
  const own = elementAt(node)?.closest(LINES);
  if (own && from.contains(own)) range.setStart(own, 0);
  const line = linesOf(range.cloneContents()).text.split('\n').at(-1) ?? '';
  return { letters, start: !line.trim(), spaces: line.length - line.trimEnd().length };
}
function placeAt(blocks: Iterable<Node>, { letters, start, spaces }: Spot): Point | undefined {
  let n = 0;
  for (const block of blocks) {
    const texts = document.createTreeWalker(block, NodeFilter.SHOW_TEXT);
    for (let t = texts.nextNode(); t; t = texts.nextNode()) {
      const text = t.nodeValue ?? '';
      for (const { index } of text.matchAll(/\S/g)) {
        if (start && n === letters) return [t, index];
        if (++n === letters && !start) return [t, index + 1 + Math.min(spaces, /^[^\S\n]*/.exec(text.slice(index + 1))?.[0].length ?? 0)];
      }
    }
  }
  return undefined;
}

/** Change the elements around some text, with the selection on the same letters afterwards. `change` gives the new blocks. */
export function keepSelection(root: Element, blocks: HTMLElement[], change: () => HTMLElement[]): HTMLElement[] {
  const s = selectionIn(root);
  const first = blocks[0];
  const remember = (node: Node, offset: number) => ({
    node, offset, next: node.childNodes[offset], last: node.lastChild,
    spot: first && blocks.some((b) => b.contains(node)) ? spotOf(first, node, offset) : undefined,
  });
  const ends = s && [remember(s.a, s.ao), remember(s.f, s.fo)];
  const made = change();
  const [a, f] = (ends ?? []).map(({ node, offset, next, last, spot }): Point | undefined => {
    if (root.contains(node)) return [node, offset];
    const near = next ?? last;
    if (near?.parentNode && root.contains(near)) return [near.parentNode, [...near.parentNode.childNodes].indexOf(near) + (next ? 0 : 1)];
    return spot && placeAt(made, spot);
  });
  if (a && f) restore(root, { a: a[0], ao: a[1], f: f[0], fo: f[1] });
  else if (s && made[0]) caretToEnd(made[0]);
  return made;
}
