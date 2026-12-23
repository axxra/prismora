import { builtIn, parentScope } from './locale';
import { watchAncestors } from './watch-ancestors';

/** The motion levels `data-motion` takes (`MotionLevel` of `@prismora/elements/motion` and the theme). */
export type MotionChoice = 'none' | 'reduced' | 'full';

/**
 * The motion for an element (default: the page): the nearest `data-motion` above it, the `motion` attribute of a
 * component or what the theme set further up, crossing shadow roots and slots as the tree is drawn; where none is
 * set, `reduced` or `full` by the reader's system setting (`full` on a server).
 */
export function motionChoice(el?: Element | null): MotionChoice {
  const page = globalThis.document?.documentElement;
  // Up the tree as it is drawn: out of a slot into the shadow tree that holds it, and out of a shadow root to its host.
  for (let n: Element | null = page ? el ?? page : null; n; n = parentScope(n)) {
    const motion = builtIn(n, 'getAttribute').call(n, 'data-motion');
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
