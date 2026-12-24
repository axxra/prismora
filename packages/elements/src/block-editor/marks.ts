import { LINES } from './tags';

/** Marks over a selection that can reach through several blocks: the text of each is marked, the blocks stay. */

/** White space straight in one of these is between two lines, and no text. */
const BETWEEN = /^(?:UL|OL|TABLE|THEAD|TBODY|TR)$/;

/** The selected text, as whole text nodes, in one list for each stretch that lies in one block. Code blocks have no marks. */
function selectedText(root: Element, range: Range): Text[][] {
  const all: Text[] = [];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) if (n instanceof Text && range.intersectsNode(n)) all.push(n);
  const { startContainer, startOffset, endContainer, endOffset } = range;
  const stretches: Text[][] = [];
  let block: Element | null | undefined;
  for (const node of all) {
    const from = node === startContainer ? startOffset : 0;
    const to = node === endContainer ? endOffset : node.length;
    const own = node.parentElement?.closest(LINES);
    if (from >= to || !own || own.tagName === 'PRE' || BETWEEN.test(node.parentElement?.tagName ?? '')) continue;
    // Only the selected part of the first and the last node.
    if (to < node.length) node.splitText(to);
    const text = from ? node.splitText(from) : node;
    const last = stretches.at(-1);
    if (last && own === block) last.push(text); else stretches.push([text]);
    block = own;
  }
  return stretches;
}

/** Put a mark around text that lies in one block, and join it with the same mark beside it. */
function wrap(first: Text, last: Text, selector: string, mark: HTMLElement): void {
  const range = document.createRange();
  range.setStartBefore(first);
  range.setEndAfter(last);
  // Whole elements instead of an empty rest of them: what starts at the start of a <strong> starts before it.
  while (range.startOffset === 0 && range.startContainer !== range.commonAncestorContainer) range.setStartBefore(range.startContainer);
  while (range.endOffset === range.endContainer.childNodes.length && range.endContainer !== range.commonAncestorContainer) range.setEndAfter(range.endContainer);
  mark.append(range.extractContents());
  for (const same of mark.querySelectorAll(selector)) same.replaceWith(...same.childNodes);
  range.insertNode(mark);
  const same = (n: Node | null): n is Element => n instanceof Element && n.matches(selector) && n.getAttribute('href') === mark.getAttribute('href');
  if (same(mark.previousSibling)) { mark.prepend(...mark.previousSibling.childNodes); mark.previousSibling.remove(); }
  if (same(mark.nextSibling)) { mark.append(...mark.nextSibling.childNodes); mark.nextSibling.remove(); }
}

/** Take a mark off some of its text: what stands before and after that text keeps a mark of its own. */
function unwrap(mark: Element, first: Text, last: Text): void {
  const range = document.createRange();
  const rest = () => {
    const part = range.extractContents();
    if (!part.textContent && !part.querySelector('img, br, iframe')) return [];
    const own = mark.cloneNode();
    own.appendChild(part);
    return [own];
  };
  range.selectNodeContents(mark);
  if (mark.contains(first)) { range.setEndBefore(first); mark.before(...rest()); }
  range.selectNodeContents(mark);
  if (mark.contains(last)) { range.setStartAfter(last); mark.after(...rest()); }
  mark.replaceWith(...mark.childNodes);
}

/**
 * Put a mark on the selected text, or take it off when all of the text has it. `selector` finds the mark, `make` gives a
 * new one. Gives what is selected afterwards: the same text.
 */
export function toggleMark(root: Element, selection: Range, selector: string, make: () => HTMLElement): Range {
  const range = document.createRange();
  const { startContainer: start, startOffset: at } = selection;
  if (selection.collapsed) {
    // Nothing selected: the mark around the caret goes.
    const mark = start.parentElement?.closest(selector);
    if (mark && root.contains(mark)) mark.replaceWith(...mark.childNodes);
    range.setStart(start, at);
    return range;
  }
  const stretches = selectedText(root, selection);
  const markOf = (text: Text) => text.parentElement?.closest(selector);
  const on = stretches.every((texts) => texts.every(markOf));
  for (const texts of stretches) {
    const [first, last] = [texts[0], texts.at(-1)];
    if (!first || !last) continue;
    if (!on) { if (!texts.every(markOf)) wrap(first, last, selector, make()); continue; }
    for (const mark of new Set(texts.map(markOf))) if (mark) unwrap(mark, first, last);
  }
  const [first, last] = [stretches[0]?.[0], stretches.at(-1)?.at(-1)];
  if (!first || !last) return selection;
  range.setStart(first, 0);
  range.setEnd(last, last.length);
  // The pieces of a text that was cut are one text again; the range goes along.
  root.normalize();
  return range;
}
