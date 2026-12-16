import { state, watch } from '#lib/reactive.ts';

export type Mode = 'light' | 'dark';

/** The colour mode the site shows at this moment: the one picked (`data-mode` on <html>), else the device's. */
export function siteMode(): Mode {
  const m = document.documentElement.dataset.mode;
  return m === 'light' || m === 'dark' ? m : matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
}

/**
 * What Display settings put on <html>: the mode shown, the theme and surface picked, and the corners and density
 * tuned (numbers in the parameters' units, `--pm-radius` and `--pm-density`), '' for none.
 */
export interface SiteLook { mode: Mode; theme: string; surface: string; radius: string; density: string }

const LOOK_ATTRIBUTES = ['data-mode', 'data-theme', 'data-surface', 'style'];
/** The number of a tuned parameter, without its unit ('' when not tuned). */
const tuned = (root: HTMLElement, token: string) => { const n = Number.parseFloat(root.style.getPropertyValue(token)); return Number.isFinite(n) ? String(n) : ''; };

/**
 * The site's look as <html> carries it, for what is drawn outside this page's styles: a preview in a frame, which is
 * a document of its own and has to be told, or a link to one. Call it while a component is set up; `current` follows
 * Display settings and the device's colour scheme.
 */
export function useSiteLook(): { readonly current: SiteLook } {
  const look = state<SiteLook>({ mode: 'light', theme: '', surface: '', radius: '', density: '' });
  watch(() => {
    const root = document.documentElement;
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const read = () => {
      const d = root.dataset;
      look.value = { mode: siteMode(), theme: d.theme ?? '', surface: d.surface ?? '', radius: tuned(root, '--pm-radius'), density: tuned(root, '--pm-density') };
    };
    read();
    const seen = new MutationObserver(read);
    seen.observe(root, { attributes: true, attributeFilter: LOOK_ATTRIBUTES });
    dark.addEventListener('change', read);
    return () => { seen.disconnect(); dark.removeEventListener('change', read); };
  });
  return { get current() { return look.value; } };
}

/** The colour mode the site shows now (see `useSiteLook`). */
export function useSiteMode(): { readonly current: Mode } {
  const look = useSiteLook();
  return { get current() { return look.current.mode; } };
}
