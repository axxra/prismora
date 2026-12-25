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

/** The menu, dialog or other layer that Enter was pressed in, and none for the page. */
let layer: EventTarget | undefined;
/**
 * Enter that is held repeats, and acts only in the layer it was pressed in. The one that opens a menu or a dialog moves
 * the focus into it: the next repeat would choose the first item there, or press the first button.
 */
function holdEnter(e: KeyboardEvent): void {
  if (e.key !== 'Enter') return;
  const now = e.composedPath().find((n) => n instanceof Element && n.matches('[popover], dialog'));
  if (!e.repeat) layer = now;
  else if (now !== layer) { e.preventDefault(); e.stopImmediatePropagation(); }
}

/** Starts following the input once per page; elements call it as they start. Nothing on a server. */
export function watchInputModality(): void {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  const root = document.documentElement;
  const set = (input: 'keyboard' | 'pointer') => {
    if (root.dataset['pmInput'] === input) return;
    root.dataset['pmInput'] = input;
    try { sessionStorage.setItem(KEY, input); } catch { /* storage off */ }
  };
  try { const saved = sessionStorage.getItem(KEY); if (saved === 'keyboard' || saved === 'pointer') root.dataset['pmInput'] = saved; } catch { /* storage off */ }
  document.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey && /^(Tab|Arrow|Enter$| $|Home$|End$|Page)/.test(e.key)) set('keyboard'); }, true);
  document.addEventListener('pointerdown', () => set('pointer'), true);
  document.addEventListener('keydown', holdEnter, true);
}
