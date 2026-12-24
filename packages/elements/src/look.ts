/**
 * When an element may look at the page: its computed style, its size, a position.
 *
 * Each of these makes the browser work out the style, or the layout, of everything that changed since the last time.
 * Elements that look while they are put in, or that look and write one after another, cost one such round each. So
 * they ask here, and all of them look together, before the first of them writes.
 */

/** It only reads, and gives back what to change. */
export type Look = () => VoidFunction | undefined;

/** Every look comes before the first change. */
export const together = (looks: Iterable<Look>): void => { Array.from(looks, (look) => look()).forEach((change) => change?.()); };

const soon = new Set<Look>();
const flush = () => {
  const looks = [...soon];
  soon.clear();
  together(looks);
};
/** Look once this task has put in everything, before the elements draw: for the computed style, not for sizes. */
export function afterTask(look: Look): void {
  if (!soon.size) queueMicrotask(flush);
  soon.add(look);
}
/** For an element that draws now: its look, if it still waits, and with it those of all others. */
export const lookFirst = (look: Look): void => { if (soon.has(look)) flush(); };

/** What each element asked for. Held weakly: a page in the background makes no frames, and what leaves it meanwhile has to go. */
const asked = new WeakMap<Element, Set<Look>>();
let later: WeakRef<Element>[] = [];
let frame = 0;
let boxes: ResizeObserver | undefined;
const run = () => {
  cancelAnimationFrame(frame);
  boxes?.disconnect();
  const looks = later.flatMap((ref) => {
    const el = ref.deref();
    const all = el && asked.get(el);
    const now = el?.isConnected && all ? [...all] : [];
    all?.clear();
    return now;
  });
  later = [];
  together(looks);
};
/**
 * Look at the place of `el` before it is painted: as the next frame begins. An element that is put in while a frame is
 * being made would be painted before that, so its first look comes when its box is reported, in that same frame.
 */
export function beforePaint(el: Element, look: Look): void {
  if (!later.length) frame = requestAnimationFrame(run);
  const looks = asked.get(el);
  if (!looks?.size) later.push(new WeakRef(el));
  if (looks) { looks.add(look); return; }
  asked.set(el, new Set([look]));
  if (typeof ResizeObserver === 'function') (boxes ??= new ResizeObserver(run)).observe(el);
}
