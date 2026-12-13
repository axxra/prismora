/** A step on the way up: an element, or the shadow root between a component's inside and the component. */
type Step = { dataset?: DOMStringMap | undefined; assignedSlot?: Step | null; parentNode?: Step | null | undefined; host?: Step };

/**
 * Whether movement should be left out for an element (default: the page). The nearest `data-motion` decides, the
 * `motion` attribute of a component or what the theme set further up: `none` and `reduced` say yes, `full` says no,
 * even against the system setting. With none set, the reader's "reduce motion" setting. False on a server.
 */
export function reducedMotion(el?: Element | null): boolean {
  // Up the tree as it is drawn: out of a slot into the shadow tree that holds it, and out of a shadow root to its host.
  for (let n = (el ?? globalThis.document?.documentElement) as Step | null | undefined; n; n = n.assignedSlot ?? n.parentNode ?? n.host) {
    const motion = n.dataset?.['motion'];
    if (motion === 'none' || motion === 'reduced') return true;
    if (motion === 'full') return false;
  }
  return !!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
}
