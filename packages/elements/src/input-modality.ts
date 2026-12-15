/**
 * How the person last moved through the page, on `<html>`: `data-pm-input="keyboard"` after a key that moves the
 * focus (Tab, the arrows, Enter or Space on a control), `"pointer"` after a press of the pointer. Kept for the tab's
 * next page too, so a full page load after a click is not taken for a keyboard's. Unset (no script, or before any
 * input), the browser's own `:focus-visible` decides alone.
 *
 * The foundation keys the focus ring of what a script focuses on it: an element that is not a control and takes the
 * focus only from a script (`tabindex="-1"`: a page's title or main after a client-side page change, a skip link's
 * target) shows the ring after the keyboard, so a screen reader and a keyboard user see where they are, and not
 * after a click, where it is only noise. The browser's own `:focus-visible` still decides for everything else.
 */
const KEY = 'pm-input';
let watching = false;

/** Starts following the input once per page; elements call it as they start. Nothing on a server. */
export function watchInputModality(): void {
  if (watching || typeof document === 'undefined' || typeof addEventListener === 'undefined') return;
  watching = true;
  const root = document.documentElement;
  const set = (keyboard: boolean) => {
    const input = keyboard ? 'keyboard' : 'pointer';
    root.setAttribute('data-pm-input', input);
    try { sessionStorage.setItem(KEY, input); } catch { /* storage off */ }
  };
  try { const saved = sessionStorage.getItem(KEY); if (saved === 'keyboard' || saved === 'pointer') root.setAttribute('data-pm-input', saved); } catch { /* storage off */ }
  addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey && /^(Tab|Arrow|Enter$| $|Home$|End$|Page)/.test(e.key)) set(true); }, true);
  addEventListener('pointerdown', () => set(false), true);
}
