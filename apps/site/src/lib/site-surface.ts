import { useSiteLook } from './site-mode.ts';
import { SITE_SURFACE } from './themes.ts';

/**
 * The surface the site is drawn on now: the one a visitor picked in Display settings (`data-surface` on <html>),
 * else the site's default. For what must name a surface outside this page: a preview in a frame, a link to one.
 * Call it while a component is set up; `current` follows the choice.
 */
export function useSiteSurface(): { readonly current: string } {
  const look = useSiteLook();
  return { get current() { return look.current.surface || SITE_SURFACE; } };
}
