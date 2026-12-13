/**
 * Page changes that move like an app: a new page slides in over the old one, going back slides it away, and
 * switching tabs cross-fades. Built on view transitions; where they are missing, or the person asked for reduced
 * motion, the update simply runs. No Lit, nothing happens on import.
 *
 * The animations are in the app shell's stylesheet (`@prismora/elements/css`, or adopted by `<pm-app>`): they read
 * `data-pm-nav` on `<html>`, which this sets for the length of the transition.
 */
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
  const doc = typeof document === 'undefined' ? undefined : (document as Document & { startViewTransition?: (cb: () => void | Promise<void>) => { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> } });
  const chosen = options.transition ?? transitionName(doc?.querySelector('pm-app')?.getAttribute('transition'));
  if (!doc?.startViewTransition || reducedMotion() || chosen === 'none') { await update(); return; }
  const root = doc.documentElement;
  const mine = ++latest;
  root.dataset['pmNav'] = kind;
  if (chosen) root.dataset['pmTransition'] = chosen;
  else delete root.dataset['pmTransition'];
  const transition = doc.startViewTransition(update);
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
