/**
 * The surface the site is drawn on now: the one a visitor picked in Display settings (`data-surface` on <html>),
 * else the site's default. For what must name a surface outside this page: a preview in a frame, a link to one.
 * Call it while a component is set up; `current` follows the choice.
 */
import { SITE_SURFACE } from './themes';

export function useSiteSurface(): { readonly current: string } {
  let chosen = $state<string | undefined>();
  $effect(() => {
    const root = document.documentElement;
    const read = () => { chosen = root.dataset.surface; };
    read();
    const seen = new MutationObserver(read);
    seen.observe(root, { attributes: true, attributeFilter: ['data-surface'] });
    return () => seen.disconnect();
  });
  return { get current() { return chosen ?? SITE_SURFACE; } };
}
