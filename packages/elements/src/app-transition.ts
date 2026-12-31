/**
 * Page changes that move like an app: a new page slides in over the old one, going back slides it away, and
 * switching tabs cross-fades. Built on view transitions; where they are missing, or the person asked for reduced
 * motion, the update simply runs. No Lit, nothing happens on import.
 *
 * The animations are in the app shell's stylesheet (`@prismora/elements/css`, or adopted by `<pm-app>`): they read
 * `data-pm-nav` on `<html>`, which this sets for the length of the transition.
 */
import { pressesCount } from './press-during-transition';
import { reducedMotion } from './reduced-motion';
import { transitionName, type TransitionName } from './transition';

export type NavigationKind = 'push' | 'pop' | 'tab';

type VT = { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> };

/** How one page change moves. */
export interface ViewTransitionOptions {
  /**
   * `none`, `fade`, `scale`, `slide-up`, `slide-down`, `slide-start`, `slide-end`, `expand` or `custom`; unset, the
   * `transition` attribute of the page's `<pm-app>`, else the motion of `kind` (push slides in, pop back, tab fades).
   */
  transition?: TransitionName | undefined;
  /** With `custom`: animate the transition's pseudo-elements yourself, once it is ready (it ends when they have). */
  animate?: ((transition: VT) => unknown) | undefined;
}

/** The last transition started: only its end clears the markers. */
let latest = 0;

/**
 * Run `update` (your router's navigation, or any DOM change) inside a view transition.
 * `push` for going deeper, `pop` for going back, `tab` for moving between top-level sections.
 * Resolves when the new page is shown.
 */
export async function viewTransition(update: () => void | Promise<void>, kind: NavigationKind = 'push', options: ViewTransitionOptions = {}): Promise<void> {
  // Not in every browser.
  const doc: (Pick<Document, 'documentElement' | 'querySelector'> & Partial<Pick<Document, 'startViewTransition'>>) | undefined = typeof document === 'undefined' ? undefined : document;
  const chosen = options.transition ?? transitionName(doc?.querySelector('pm-app')?.getAttribute('transition'));
  if (!doc?.startViewTransition || reducedMotion() || chosen === 'none') { await update(); return; }
  const root = doc.documentElement;
  const mine = ++latest;
  root.dataset['pmNav'] = kind;
  if (chosen) root.dataset['pmTransition'] = chosen;
  else delete root.dataset['pmTransition'];
  const transition = doc.startViewTransition(update);
  pressesCount(transition);
  if (chosen === 'custom' && options.animate) {
    const animate = options.animate;
    void transition.ready.then(() => animate(transition)).catch(() => {});
  }
  // The markers stay until the animation ends, then go even if the transition was skipped or failed; those of a
  // later transition stay.
  const clear = () => {
    if (mine !== latest) return;
    delete root.dataset['pmNav'];
    delete root.dataset['pmTransition'];
  };
  transition.finished.then(clear, clear);
  // Skipped (another transition started, the tab hidden): `ready` rejects, and nothing waits on it.
  transition.ready.catch(() => {});
  await transition.updateCallbackDone;
}

/** Which navigations an app's router reports, by the events it fires. */
export interface FollowNavigationOptions {
  /** The event (or events) fired when a navigation starts. */
  start: string | readonly string[];
  /** The events fired when it is over: done, cancelled or failed. */
  end: string | readonly string[];
  /** Where they are fired (default `document`). */
  target?: EventTarget | undefined;
  /** Whether a start is a change of page (not of hash or query): a page change animates. Default: every start. */
  isPageChange?: ((event: Event) => boolean) | undefined;
  /** Mark `<html>` busy (`data-busy`) while it loads: the page's busy styles show after a short wait. Default true. */
  busy?: boolean | undefined;
}

/** Once the view transition under way, if any, and every animation of its pseudo-elements have ended. */
async function settled(): Promise<void> {
  const active: unknown = Reflect.get(document, 'activeViewTransition');
  if (active && typeof active === 'object' && 'finished' in active && active.finished instanceof Promise) await active.finished.catch(() => {});
  // A router may end its navigation before the transition's animations begin: they start by the next frame.
  await new Promise((r) => requestAnimationFrame(r));
  const running = document.documentElement.getAnimations({ subtree: true })
    .filter((a) => a.effect instanceof KeyframeEffect && !!a.effect.pseudoElement?.startsWith('::view-transition'));
  await Promise.allSettled(running.map((a) => a.finished));
}

/**
 * Follow an app router's navigations by its own start and end events: while a page change is under way `<html>` has
 * `data-page-transition` (the page change of the site sheet: the next page dissolves in, and what both pages have stays still)
 * and `data-busy` (the busy bar and dimming, after a short wait). Busy ends with the navigation; the transition
 * marker once the browser has finished the view transition's animations, however long the theme made them (their
 * own `finished`, never a duration read from CSS). Nothing animates where reduced motion is asked for. Returns a
 * function that stops following.
 */
export function followNavigation(options: FollowNavigationOptions): () => void {
  if (typeof document === 'undefined') return () => {};
  const target = options.target ?? document;
  const root = document.documentElement;
  const list = (v: string | readonly string[]) => (typeof v === 'string' ? [v] : [...v]);
  let run = 0;
  const start = (e: Event) => {
    if (options.isPageChange && !options.isPageChange(e)) return;
    run++;
    if (options.busy !== false) root.setAttribute('data-busy', '');
    if (!reducedMotion()) root.setAttribute('data-page-transition', '');
  };
  const end = () => {
    const mine = run;
    root.removeAttribute('data-busy');
    if (!root.hasAttribute('data-page-transition')) return;
    void settled().then(() => { if (mine === run) root.removeAttribute('data-page-transition'); });
  };
  pressesCount();
  for (const type of list(options.start)) target.addEventListener(type, start);
  for (const type of list(options.end)) target.addEventListener(type, end);
  return () => {
    for (const type of list(options.start)) target.removeEventListener(type, start);
    for (const type of list(options.end)) target.removeEventListener(type, end);
    root.removeAttribute('data-busy');
    root.removeAttribute('data-page-transition');
  };
}
