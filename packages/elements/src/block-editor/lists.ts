import { isList, listKind, newList, wordsOf } from './tags';

/** The items of a list: moving them in and out, putting them together, and the boxes of a checklist. */

/** The items whose own text a selection touches, without those nested in another of them. */
export function itemsIn(range: Range, root: Element): HTMLElement[] {
  const start = range.startContainer;
  const item = (start instanceof Element ? start : start.parentElement)?.closest<HTMLElement>('li');
  if (range.collapsed) return item && root.contains(item) ? [item] : [];
  const touched = [...root.querySelectorAll<HTMLElement>('li')].filter((li) => [...li.childNodes].some((n) => !isList(n) && range.intersectsNode(n)));
  return touched.filter((li) => !touched.some((other) => other !== li && other.contains(li)));
}

/** The item a list item is nested in. (An editor can stand in an item of the page: that one is not meant.) */
const itemAround = (li: Element) => { const up = li.parentElement?.parentElement; return up?.tagName === 'LI' ? up : undefined; };
export const canIndent = (li: Element, out: boolean): boolean => !!(out ? itemAround(li) : li.previousElementSibling);

/** The list that ends an item, or a new one there like another. */
function listIn(li: Element, like: Element, fits: (list: Element) => boolean): Element {
  const last = [...li.childNodes].filter((n) => n.nodeType !== Node.TEXT_NODE || n.nodeValue?.trim()).at(-1);
  return isList(last) && fits(last) ? last : li.appendChild(newList(listKind(like)));
}

/** Move an item under the one before it, or (`out`) after the one around it: the items after it come along, under it. */
export function indentItem(li: HTMLElement, out: boolean): void {
  const list = li.parentElement;
  const above = li.previousElementSibling;
  if (!list || !canIndent(li, out)) return;
  if (!out) { if (above) listIn(above, list, () => true).append(li); return; }
  const after = [...list.children].slice([...list.children].indexOf(li) + 1);
  itemAround(li)?.after(li);
  if (after.length) listIn(li, list, (own) => listKind(own) === listKind(list)).append(...after);
  if (!list.firstElementChild) list.remove();
}

/** Take an item away, with a list that is empty without it. */
export function dropItem(li: Element): void {
  const list = li.parentElement;
  li.remove();
  if (list && !list.firstElementChild) list.remove();
}
/** The end of the words of an item, before the <br> that ends their line and what is nested in it. */
export function endOfWords(li: Element): number {
  const words = wordsOf(li);
  return words.length - (words.at(-1)?.nodeName === 'BR' ? 1 : 0);
}

export function toggleTick(li: Element): void {
  if (li.getAttribute('data-checked') === 'true') li.removeAttribute('data-checked'); else li.setAttribute('data-checked', 'true');
}

/** The checklist item whose box a pointer is on: the space before its first line, where the stylesheet draws it. */
export function boxAt(e: MouseEvent): HTMLElement | undefined {
  const li = e.target instanceof Element ? e.target.closest<HTMLElement>('li') : null;
  if (!li?.parentElement?.hasAttribute('data-checklist')) return undefined;
  const { left, right, top } = li.getBoundingClientRect();
  const { direction, lineHeight, paddingInlineStart } = getComputedStyle(li);
  const x = direction === 'rtl' ? right - e.clientX : e.clientX - left;
  return x < parseFloat(paddingInlineStart) && e.clientY - top < (parseFloat(lineHeight) || 24) ? li : undefined;
}
