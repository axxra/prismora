

/* ------------------------------------------------------------------ */
/* Light-DOM popover hosts: the element itself is the popover, so      */
/* native popovertarget / interestfor / ARIA ids work in the same tree. */
/* ------------------------------------------------------------------ */

/** Position a popover next to its anchor when CSS anchor positioning is unavailable. */
export function fallbackPosition(pop: HTMLElement, anchor: Element, placement: 'top' | 'bottom' = 'bottom') {
  if (globalThis.CSS?.supports?.('position-area: block-end')) return;
  const a = anchor.getBoundingClientRect();
  const p = pop.getBoundingClientRect();
  const gap = 6;
  let top = placement === 'top' ? a.top - p.height - gap : a.bottom + gap;
  if (top + p.height > innerHeight) top = a.top - p.height - gap;
  if (top < 0) top = a.bottom + gap;
  let left = placement === 'top' ? a.left + a.width / 2 - p.width / 2 : a.left;
  left = Math.max(8, Math.min(left, innerWidth - p.width - 8));
  Object.assign(pop.style, { position: 'fixed', inset: 'auto', margin: '0', top: `${top}px`, left: `${left}px` });
}
