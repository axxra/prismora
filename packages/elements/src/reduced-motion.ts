import { watchAncestors } from './watch-ancestors';

/** A step on the way up: an element, or the shadow root between a component's inside and the component. */
export type Step = { dataset?: DOMStringMap | undefined; assignedSlot?: Step | null; parentNode?: Step | null | undefined; host?: Step };

export const composedParent = (n: Step) => n.assignedSlot ?? n.parentNode ?? n.host;

/** The motion levels `data-motion` takes (`MotionLevel` of `@prismora/elements/motion` and the theme). */
export type MotionChoice = 'none' | 'reduced' | 'full';

/**
 * The motion for an element (default: the page): the nearest `data-motion` above it, the `motion` attribute of a
 * component or what the theme set further up, crossing shadow roots and slots as the tree is drawn; where none is
 * set, `reduced` or `full` by the reader's system setting (`full` on a server).
 */
export function motionChoice(el?: Element | null): MotionChoice {
  // Up the tree as it is drawn: out of a slot into the shadow tree that holds it, and out of a shadow root to its host.
  for (let n: Step | null | undefined = el ?? globalThis.document?.documentElement; n; n = composedParent(n)) {
    const motion = n.dataset?.['motion'];
    if (motion === 'none' || motion === 'reduced' || motion === 'full') return motion;
  }
  return globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'reduced' : 'full';
}

/**
 * Whether movement should be left out for an element (default: the page). The nearest `data-motion` decides, the
 * `motion` attribute of a component or what the theme set further up: `none` and `reduced` say yes, `full` says no,
 * even against the system setting. With none set, the reader's "reduce motion" setting. False on a server.
 */
export const reducedMotion = (el?: Element | null): boolean => motionChoice(el) !== 'full';

/** Suspend continuous motion while the element or tab is hidden. Keep the user's pause independent. */
export function watchMotion(el: Element, change: (visible: boolean, still: boolean) => void) {
  if (typeof IntersectionObserver !== 'function' || typeof matchMedia !== 'function') {
    change(false, true);
    return () => {};
  }
  const doc = el.ownerDocument;
  let visible = false;
  const update = () => change(visible && !doc.hidden, reducedMotion(el));
  const io = new IntersectionObserver((entries) => { visible = !!entries.at(-1)?.isIntersecting; update(); });
  io.observe(el);
  const observer = new MutationObserver(update);
  const stop = watchAncestors(el, (node) => observer.observe(node, { attributeFilter: ['data-motion'] }), () => observer.disconnect(), update);
  const media = matchMedia('(prefers-reduced-motion: reduce)');
  media.addEventListener('change', update);
  doc.addEventListener('visibilitychange', update);
  update();
  return () => {
    io.disconnect();
    stop();
    media.removeEventListener('change', update);
    doc.removeEventListener('visibilitychange', update);
  };
}
