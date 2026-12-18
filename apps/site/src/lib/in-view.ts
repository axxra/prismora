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
