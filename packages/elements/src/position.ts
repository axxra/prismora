/** The popovers whose place is written on them. */
const placed = new WeakSet<HTMLElement>();
/** Whether a popover has a place of its own: at the pointer, or beside its button where the stylesheet cannot do that. */
export const isPlaced = (pop: HTMLElement): boolean => placed.has(pop);

/** Put an open popover at a point of the window. */
export function placeAt(pop: HTMLElement, top: number, left: number): void {
  placed.add(pop);
  Object.assign(pop.style, { position: 'fixed', inset: 'auto', margin: '0', top: `${top}px`, left: `${left}px` });
}

/** Take the place that a popover was given away again: the stylesheet places it, beside what opens it. */
export function unplace(pop: HTMLElement): void {
  if (placed.delete(pop)) for (const key of ['position', 'inset', 'margin'] as const) pop.style[key] = '';
}

/** Position a popover next to its anchor when CSS anchor positioning is unavailable. */
export function fallbackPosition(pop: HTMLElement, anchor: Element, placement: 'top' | 'bottom' | 'start' | 'end' = 'bottom') {
  if (globalThis.CSS?.supports?.('position-area: block-end')) return;
  const a = anchor.getBoundingClientRect();
  const p = pop.getBoundingClientRect();
  const gap = 6;
  if (placement === 'start' || placement === 'end') {
    // Beside the anchor (submenus, side popovers); flips to the other side when there is no room.
    const rtl = getComputedStyle(pop).direction === 'rtl';
    const after = (placement === 'end') !== rtl;
    let x = after ? a.right + gap : a.left - p.width - gap;
    if (x + p.width > innerWidth - 8) x = a.left - p.width - gap;
    if (x < 8) x = Math.min(a.right + gap, innerWidth - p.width - 8);
    placeAt(pop, Math.max(8, Math.min(a.top, innerHeight - p.height - 8)), Math.max(8, x));
    return;
  }
  let top = placement === 'top' ? a.top - p.height - gap : a.bottom + gap;
  if (top + p.height > innerHeight) top = a.top - p.height - gap;
  // No room above it nor below it: over it, inside the window.
  if (top < 0) top = Math.max(8, Math.min(a.bottom + gap, innerHeight - p.height - 8));
  const left = placement === 'top' ? a.left + a.width / 2 - p.width / 2 : a.left;
  placeAt(pop, top, Math.max(8, Math.min(left, innerWidth - p.width - 8)));
}
