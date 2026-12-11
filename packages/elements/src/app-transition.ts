/**
 * Page changes that move like an app: a new page slides in over the old one, going back slides it away, and
 * switching tabs cross-fades. Built on view transitions; where they are missing, or the person asked for reduced
 * motion, the update simply runs. No Lit, nothing happens on import.
 *
 * The animations are in the app shell's stylesheet (`@prismora/elements/css`, or adopted by `<pm-app>`): they read
 * `data-pm-nav` on `<html>`, which this sets for the length of the transition.
 */
import { reducedMotion } from './reduced-motion';

export type NavigationKind = 'push' | 'pop' | 'tab';

/**
 * Run `update` (your router's navigation, or any DOM change) inside a view transition.
 * `push` for going deeper, `pop` for going back, `tab` for moving between top-level sections.
 * Resolves when the new page is shown.
 */
export async function viewTransition(update: () => void | Promise<void>, kind: NavigationKind = 'push'): Promise<void> {
  const doc = typeof document === 'undefined' ? undefined : (document as Document & { startViewTransition?: (cb: () => void | Promise<void>) => { ready: Promise<void>; finished: Promise<void>; updateCallbackDone: Promise<void> } });
  if (!doc?.startViewTransition || reducedMotion()) { await update(); return; }
  const root = doc.documentElement;
  root.dataset.pmNav = kind;
  const transition = doc.startViewTransition(update);
  // The marker stays until the animation ends, then goes even if the transition was skipped or failed.
  const clear = () => { if (root.dataset.pmNav === kind) delete root.dataset.pmNav; };
  transition.finished.then(clear, clear);
  // Skipped (another transition started, the tab hidden): `ready` rejects, and nothing waits on it.
  transition.ready.catch(() => {});
  await transition.updateCallbackDone;
}
