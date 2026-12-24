import type { ReactiveElement } from 'lit';
import { byId } from './id-ref';

/** The fields that the page names, each with what looks for other words. */
const watching = new WeakMap<Element, MutationObserver>();

/** The words of a `<label>`, without those of the field that stands in it. */
const words = (node: Node, field: Node): string =>
  node === field ? '' : node.nodeType === Node.TEXT_NODE ? node.nodeValue ?? '' : [...node.childNodes].map((child) => words(child, field)).join('');

/**
 * What the page calls a field, in the order of a native one: by `aria-labelledby`, by `aria-label`, else by its `<label>`
 * elements (with `for`, or around it). `seen` gets each element that has the words. The labels are asked for last: a
 * browser goes through the whole page to find them.
 */
export function pageName(el: Element & { readonly labels?: Iterable<Node> | null }, seen?: (node: Node) => void): string {
  const read = (nodes: Iterable<Node>) => [...nodes].map((node) => { seen?.(node); return words(node, el).trim(); }).join(' ');
  const ids = el.getAttribute('aria-labelledby');
  return (ids && read(ids.split(/\s+/).flatMap((id) => byId(el, id) ?? []))) || el.getAttribute('aria-label') || read(el.labels ?? []);
}

/**
 * The name of a field that has no `label` (`pageName`). The field says it inside, where a screen reader looks for it, and
 * is drawn again when the words change. A `<label>` that comes later, or goes, is no change of the field: it is read when
 * the focus comes to the field. A server (`blind`) knows only what is on the element itself.
 */
export function pageLabel(el: ReactiveElement & { readonly labels: Iterable<Node> }, blind: boolean): string {
  if (blind) return el.getAttribute('aria-label') ?? '';
  let watch = watching.get(el);
  if (!watch) {
    const again = () => el.requestUpdate();
    watching.set(el, (watch = new MutationObserver(again)));
    watch.observe(el, { attributeFilter: ['aria-label', 'aria-labelledby'] });
    el.addEventListener('focusin', again);
  }
  return pageName(el, (node) => watch.observe(node, { childList: true, characterData: true, subtree: true }));
}

/**
 * Press what is in a field when the field itself is pressed: by the page's `<label>` for it, or by a script's `click()`.
 * A press beside what is in it comes to the field too, and looks the same but for one thing: the field is what stands
 * under the pointer.
 */
export function pressInside(el: HTMLElement, press: VoidFunction): void {
  el.addEventListener('click', (e) => {
    const root = el.getRootNode();
    if (e.composedPath()[0] !== el || (e.detail && (root instanceof ShadowRoot ? root : document).elementFromPoint(e.clientX, e.clientY) === el)) return;
    // The click inside takes its place, also for a `<label>` around the field, which would press it once more.
    e.preventDefault();
    e.stopImmediatePropagation();
    press();
  }, true);
}
