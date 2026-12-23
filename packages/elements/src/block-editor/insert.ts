import { caretToEnd, caretToStart, elementAt } from './caret';
import { parse, sanitizeBlocks, sanitizeLines } from './content';
import { emptyLine, isBare, isBlock, isList, LINES, wordsOf } from './tags';

/** Putting content from elsewhere at the caret, the same way in every browser. */

/** Cut an element in two at a place in it, with the marks around that place in both. Gives the second part. */
function cut(el: Element, at: Range): Element {
  const rest = document.createRange();
  rest.setStart(at.startContainer, at.startOffset);
  rest.setEndAfter(el);
  const part = rest.extractContents().firstElementChild ?? el.cloneNode();
  el.after(part);
  return el.nextElementSibling ?? el;
}
/** Enter in a line: what stands after the caret goes on in a line like it, and a part without words gets an empty line. */
export function splitLine(line: HTMLElement): void {
  const selection = document.getSelection();
  if (!selection?.rangeCount) return;
  const rest = cut(line, selection.getRangeAt(0));
  for (const part of [line, rest]) {
    if (wordsOf(part).some((n) => n.textContent?.trim() || (n instanceof Element && (n.matches('img, iframe') || n.querySelector('img, iframe'))))) continue;
    part.prepend(document.createElement('br'));
    // A new item of a checklist starts unticked.
    part.removeAttribute('data-checked');
  }
  selection.collapse(rest, 0);
}

/** Blocks between the two parts of a line. A paragraph at either end goes on with the words it meets there. */
function insertBlocks(line: HTMLElement, at: Range, blocks: Element[], end: Text): void {
  const rest = cut(line, at);
  line.after(...blocks);
  if (isBare(line)) line.replaceChildren();
  if (blocks[0]?.tagName === 'P' && (line.firstChild || line.tagName !== 'P')) { line.append(...blocks[0].childNodes); blocks.shift()?.remove(); }
  else if (!line.firstChild) line.remove();
  const last = blocks.at(-1);
  if (isBare(rest)) { rest.remove(); if (!last) line.append(end); }
  else if (!last) { line.append(end, ...rest.childNodes); rest.remove(); }
  else if (last.tagName === 'P') { rest.prepend(...last.childNodes, end); last.remove(); }
  if (end.parentNode || !last) return;
  // After a picture or a divider, on the line that follows it.
  if (!/^(?:FIGURE|HR)$/.test(last.tagName)) { caretToEnd(last); return; }
  if (!last.nextElementSibling) last.after(emptyLine());
  caretToStart(last.nextElementSibling ?? last);
}

/** Put HTML at the caret, cleaned: words into the line, blocks between its two parts. An item, a cell and a caption hold lines, no blocks. */
export function insertHtml(root: HTMLElement, html: string): void {
  const at = document.getSelection()?.getRangeAt(0);
  const line = elementAt(at?.startContainer)?.closest<HTMLElement>(LINES);
  if (!at || !line || !root.contains(line)) return;
  const blocks = [...parse(sanitizeBlocks(html, true)).childNodes];
  /** Marks the end of what came: the caret goes there. */
  const end = document.createTextNode('');
  if (line.tagName === 'LI' && blocks.length && blocks.every(isList)) {
    // Items go between items.
    const items = blocks.flatMap((list) => [...list.childNodes]);
    const rest = cut(line, at);
    line.after(...items);
    for (const li of [line, rest]) if (isBare(li)) li.remove();
    const last = items.at(-1);
    if (last instanceof Element) caretToEnd(last);
    return;
  }
  if (line.parentElement === root && blocks.some(isBlock)) insertBlocks(line, at, blocks.filter((n) => n instanceof Element), end);
  else {
    if (isBare(line)) line.replaceChildren();
    // Out of the marks around the caret: what comes brings its own.
    let mark = elementAt(at.startContainer);
    while (mark && mark !== line && mark.parentElement !== line) mark = mark.parentElement;
    if (mark && mark !== line) { cut(mark, at); at.setStartAfter(mark); at.collapse(true); }
    const words = document.createDocumentFragment();
    words.append(...parse(line.parentElement === root ? sanitizeBlocks(html, true) : sanitizeLines(html)).childNodes, end);
    at.insertNode(words);
  }
  if (!end.parentNode) return;
  // A space that ends a line is not drawn, and the next letter would take its place.
  const { previousSibling: words, nextSibling: after } = end;
  if (words instanceof Text && !after) words.data = words.data.replace(/ $/, '\u00a0');
  document.getSelection()?.collapse(end, 0);
}
