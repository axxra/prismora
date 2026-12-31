/**
 * Whether an element is in or near the window, for work that waits until it is looked at (a live preview in a
 * gallery card). One observer for every card on the page. `margin` is how far outside the window counts as near.
 */
type Watch = (near: boolean) => void;
const observers = new Map<string, IntersectionObserver>();
const watching = new WeakMap<Element, Watch>();

export function inView(el: Element, watch: Watch, margin = '200px'): () => void {
  let io = observers.get(margin);
  if (!io) {
    io = new IntersectionObserver((entries) => { for (const e of entries) watching.get(e.target)?.(e.isIntersecting); }, { rootMargin: margin });
    observers.set(margin, io);
  }
  watching.set(el, watch);
  io.observe(el);
  const seen = io;
  return () => { seen.unobserve(el); watching.delete(el); };
}

/** The longest that one piece holds up the others: a frame that never answers must not stop the gallery. */
const TURN_MS = 3000;
const line: Array<() => void> = [];
let busy = false;

function nextTurn(): void {
  const start = line.shift();
  busy = start !== undefined;
  start?.();
}

/**
 * Heavy pieces of a page one after the other, as a frame of this site works on the page's own thread: nine at once held a
 * click up for more than a second. Returns what ends the turn, or gives it up before it came.
 */
export function inTurn(start: () => void): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let at: 'waits' | 'runs' | 'done' = 'waits';
  const done = () => {
    if (at === 'done') return;
    const ran = at === 'runs';
    at = 'done';
    clearTimeout(timer);
    // What the visitor did meanwhile comes before the next piece.
    if (ran) setTimeout(nextTurn);
    else line.splice(line.indexOf(run), 1);
  };
  const run = () => {
    at = 'runs';
    timer = setTimeout(done, TURN_MS);
    start();
  };
  line.push(run);
  if (!busy) nextTurn();
  return done;
}

/** Decorative motion starts only once visible. Hidden tabs and unmounted views release it. */
export function motionInView(el: Element): () => void {
  const show = () => el.toggleAttribute('data-in-view', !document.hidden);
  const stop = () => {
    document.removeEventListener('visibilitychange', show);
    el.removeAttribute('data-in-view');
  };
  const unwatch = inView(el, (visible) => {
    if (!visible) return stop();
    document.addEventListener('visibilitychange', show);
    show();
  }, '0px');
  return () => { unwatch(); stop(); };
}
