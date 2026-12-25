/** The elements whose `aria-label` came from their `label`. */
const named = new WeakSet<Element>();

/** Name an element that has its role itself: its `label` is its `aria-label`, and leaves with it. One that the page wrote stays. */
export function nameHost(el: Element, label: string | null | undefined): void {
  if (label) { el.setAttribute('aria-label', label); named.add(el); }
  else if (named.delete(el)) el.removeAttribute('aria-label');
}
