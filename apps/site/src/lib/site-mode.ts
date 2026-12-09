import { state, watch } from '#lib/reactive.ts';

/**
 * The colour mode the site shows now, light or dark: the one picked (`data-mode` on <html>), else the device's.
 * For a preview in a frame, which is a document of its own and has to be told. Call it while a component is set
 * up; `current` follows the choice and the device.
 */
export function useSiteMode(): { readonly current: 'light' | 'dark' } {
  const mode = state<'light' | 'dark'>('light');
  watch(() => {
    const root = document.documentElement;
    const dark = matchMedia('(prefers-color-scheme: dark)');
    const read = () => {
      const m = root.dataset.mode;
      mode.value = m === 'light' || m === 'dark' ? m : dark.matches ? 'dark' : 'light';
    };
    read();
    const seen = new MutationObserver(read);
    seen.observe(root, { attributes: true, attributeFilter: ['data-mode'] });
    dark.addEventListener('change', read);
    return () => { seen.disconnect(); dark.removeEventListener('change', read); };
  });
  return { get current() { return mode.value; } };
}
