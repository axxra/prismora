import { beforePaint, type Look, together } from './look';

/**
 * For an element that can stand many times on a page and costs much to draw: it draws itself when it comes near the
 * screen. Until then it has no shadow tree, and its children stand for it, laid out by the page's stylesheet as they
 * were before the element was defined.
 *
 * It has the custom state `undrawn` then, and a stylesheet with a rule for that sets `--_undrawn: 1`: where none does (in
 * a shadow tree of another element) nothing waits. The state is not an attribute, which the page's framework would find
 * in the HTML of its server and report. What goes through a page without scrolling to a place draws every one that waits:
 * print, the Tab key, a search in the page.
 */
interface Waiter {
  /** Its custom states: `undrawn` while it waits. */
  states: CustomStateSet | undefined;
  /** Its children take the place the element will take, with the same content. */
  stands(): boolean;
  /** Take part in the updates of the page from now on. */
  start(): void;
  /** Be drawn at once, not with the next update. */
  draw(): void;
}

/** How far outside a box that scrolls by itself an element is near, in pixels. Chrome adds it to the window's margin of one screen. */
const MARGIN = 300;
const waiting = new Map<Element, Waiter & { look: Look }>();
const UNDRAWN = 'undrawn';
/** Tells when one comes near. */
let screens: IntersectionObserver;
/** Tells of one in a closed panel, in the frame that opens it. */
let boxes: ResizeObserver;

/** It waits no longer: it is drawn, or it left the page. */
export function stopWaiting(el: Element): Waiter | undefined {
  const waiter = waiting.get(el);
  if (waiter) {
    waiting.delete(el);
    waiter.states?.delete(UNDRAWN);
    screens.unobserve(el);
    boxes.unobserve(el);
  }
  return waiter;
}

/** Something needs the element: it is drawn with the next updates, if it still waits. */
export const wake = (el: Element): void => stopWaiting(el)?.start();

const wakeAll = () => {
  const all = [...waiting.keys()].map(stopWaiting);
  for (const waiter of all) waiter?.start();
  for (const waiter of all) waiter?.draw();
};

/** Within one screen of the window it is drawn, and so is one that its children cannot stand for. */
const look = (el: Element): VoidFunction | undefined => {
  if (waiting.get(el)?.stands() && getComputedStyle(el).getPropertyValue('--_undrawn')) {
    const shown = el.checkVisibility({ contentVisibilityAuto: true });
    const box = shown && el.getBoundingClientRect();
    const near = innerHeight + MARGIN;
    // Where scrollbars take room (the page has one, as this is far below), the one under a line too long comes with the drawing.
    const bar = shown && el.scrollWidth > el.clientWidth && innerWidth > document.documentElement.clientWidth;
    if (!bar && (!box || box.bottom < -near || box.top > innerHeight + near)) {
      (shown ? screens : boxes).observe(el);
      return;
    }
  }
  return () => wake(el);
};

/** Something about an element that may wait has changed: look whether it still can. */
export function lookAgain(el: Element): void {
  const waiter = waiting.get(el);
  if (waiter) beforePaint(el, waiter.look);
}

function observe(): void {
  screens = new IntersectionObserver((entries) => { for (const e of entries) if (e.isIntersecting) wake(e.target); }, { rootMargin: '100%', scrollMargin: `${MARGIN}px` });
  boxes = new ResizeObserver((entries) => together(entries.map(({ target }) => () => look(target))));
  // A jump (to a heading, to the end) shows in its first frame what was far away. The observer tells of it a frame later.
  let at = 0;
  window.addEventListener('scroll', () => {
    if (Math.abs(scrollY - at) < innerHeight) return;
    at = scrollY;
    waiting.forEach((_, el) => lookAgain(el));
  }, { passive: true });
  window.addEventListener('beforeprint', wakeAll);
  window.addEventListener('focusin', (e) => { for (const el of e.composedPath()) if (el instanceof Element) wake(el); });
  window.addEventListener('keydown', (e) => { if (/^(Tab|F3)$/.test(e.key) || ((e.ctrlKey || e.metaKey) && /^f$/i.test(e.key))) wakeAll(); }, true);
}

/** Draws `el` when it comes near the screen, and with the next updates where a browser cannot tell that. */
export function drawNearScreen(el: Element, waiter: Waiter): void {
  if (typeof IntersectionObserver !== 'function' || !waiter.states || !CSS.supports('selector(:state(a))')) { waiter.start(); return; }
  if (!screens) observe();
  waiter.states.add(UNDRAWN);
  waiting.set(el, { ...waiter, look: () => look(el) });
  lookAgain(el);
}
