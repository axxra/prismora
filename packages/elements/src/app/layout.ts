/**
 * Screen size classes of the app shell (no Lit, no side effects). They follow the width of the viewport, so a
 * phone turned sideways or a narrow desktop window gets the layout that fits it.
 */
import { COMPACT_QUERY } from '../sheet';

export type AppSize = 'phone' | 'tablet' | 'desktop';

/** Narrower than a desktop: phones and tablets (the `lg` breakpoint, 64rem). */
export const TOUCH_QUERY = '(width < 64rem)';

/** The size class of the viewport now. `desktop` where there is no window (server rendering). */
export function appSize(): AppSize {
  if (typeof matchMedia !== 'function') return 'desktop';
  return matchMedia(COMPACT_QUERY).matches ? 'phone' : matchMedia(TOUCH_QUERY).matches ? 'tablet' : 'desktop';
}

/** Call `fn` when the size class changes. Returns an unsubscribe function. */
export function onAppSize(fn: (size: AppSize) => void): () => void {
  if (typeof matchMedia !== 'function') return () => {};
  const queries = [matchMedia(COMPACT_QUERY), matchMedia(TOUCH_QUERY)];
  const run = () => fn(appSize());
  for (const q of queries) q.addEventListener('change', run);
  return () => { for (const q of queries) q.removeEventListener('change', run); };
}
