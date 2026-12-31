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

/** The menu, dialog or other layer that Enter or Space was pressed in, and none for the page. */
let layer: EventTarget | undefined;
/** What it was pressed on, as long as it is down. */
let pressed: EventTarget | null | undefined;
/**
 * One press of Enter or Space is for what it was pressed on. An element or the app answers as the key goes down, opens a
 * dialog or closes one, and the focus is elsewhere before the press is over. The browser then sends the rest of it there:
 * - `keypress` and `keyup`, from which it makes the click of a button, sends a form and types a space;
 * - the repeats of a key that is held, which would choose the first item of a menu that it has opened. In the layer it
 *   was pressed in they go on.
 */
function onePress(e: KeyboardEvent): void {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  const path = e.composedPath();
  if (e.type === 'keydown') {
    [pressed] = path;
    const now = path.find((n) => n instanceof Element && n.matches('[popover], dialog'));
    if (!e.repeat) layer = now;
    else if (now !== layer) { e.preventDefault(); e.stopImmediatePropagation(); }
    return;
  }
  if (pressed && pressed !== path[0]) e.preventDefault();
  if (e.type === 'keyup') pressed = undefined;
}

/**
 * Starts following the input once per page; elements call it as they start. Nothing on a server. `at` is what has the
 * focus, for a dialog that is the first of Prismora on the page: the key that opens it may be down already.
 */
export function watchInputModality(at?: Element | null): void {
  if (watching || typeof document === 'undefined') return;
  watching = true;
  pressed = at;
  const root = document.documentElement;
  const set = (input: 'keyboard' | 'pointer') => {
    if (root.dataset['pmInput'] === input) return;
    root.dataset['pmInput'] = input;
    try { sessionStorage.setItem(KEY, input); } catch { /* storage off */ }
  };
  try { const saved = sessionStorage.getItem(KEY); if (saved === 'keyboard' || saved === 'pointer') root.dataset['pmInput'] = saved; } catch { /* storage off */ }
  document.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey && /^(Tab|Arrow|Enter$| $|Home$|End$|Page)/.test(e.key)) set('keyboard'); }, true);
  document.addEventListener('pointerdown', () => set('pointer'), true);
  for (const type of ['keydown', 'keypress', 'keyup'] as const) document.addEventListener(type, onePress, true);
}
