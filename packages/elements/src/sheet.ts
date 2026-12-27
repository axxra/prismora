/**
 * Adaptive layout helpers shared by overlays (no Lit, no side effects).
 * One component, one markup: on phone-sized viewports overlays become bottom sheets that can be swiped down.
 */
import { switchedOff } from './attribute-properties';
import { holdPage } from './hold-page';
import { builtIn } from './locale';
import { reducedMotion } from './reduced-motion';
import { shared } from './shared';

/** Phone-sized viewport (matches the `width < 40rem` breakpoint used in the CSS). */
export const COMPACT_QUERY = '(width < 40rem)';

/** Phone-sized viewport (responsive layouts apply here whatever the `mobile` setting). */
export function isPhone(): boolean {
  return typeof matchMedia === 'function' && matchMedia(COMPACT_QUERY).matches;
}

// Page-wide, so setMobile() from one copy of this package reaches the elements another copy registered.
const state = /* @__PURE__ */ shared('mobile', (): { on: boolean; mirrored: boolean; listeners: Set<() => void>; observer: MutationObserver | undefined } => ({ on: false, mirrored: false, listeners: new Set(), observer: undefined }));
/**
 * Native-style mobile patterns for the whole app (default off = responsive web only). Same as `<html mobile>`.
 * When on, phones get bottom sheets for pickers, dialogs and menus, swipe-to-close and a bottom tab bar;
 * desktop is unchanged. Per area or component: `mobile` (on) / `mobile="false"` (off) on it or any ancestor
 * (crosses shadow roots).
 */
export function setMobile(on: boolean) {
  if (state.on === on) return;
  state.on = on;
  // Mirrored on <html>, so plain CSS can follow the setting too (.pm-action-bar pins itself in native mode).
  if (typeof document !== 'undefined') {
    const root = document.documentElement;
    if (on) { if (!root.hasAttribute('mobile')) { root.setAttribute('mobile', ''); state.mirrored = true; } }
    else if (state.mirrored) { root.removeAttribute('mobile'); state.mirrored = false; }
  }
  notifyMobile();
}

function notifyMobile() { for (const fn of [...state.listeners]) fn(); }
/**
 * Call `fn` whenever the native-mobile setting may have changed: a `mobile` attribute added, removed or changed
 * anywhere in the document, or `setMobile()`. Elements that cache `isMobile()` (tab bar, dialogs) subscribe while
 * connected so a switch on an ancestor takes effect at once. One shared observer, created on first use.
 * Returns an unsubscribe function.
 */
export function onMobileChange(fn: () => void): () => void {
  state.listeners.add(fn);
  if (!state.observer && typeof MutationObserver === 'function' && typeof document !== 'undefined') {
    state.observer = new MutationObserver(notifyMobile);
    state.observer.observe(document.documentElement, { attributes: true, attributeFilter: ['mobile'], subtree: true });
  }
  return () => {
    state.listeners.delete(fn);
    if (!state.listeners.size) { state.observer?.disconnect(); state.observer = undefined; }
  };
}

/** Native mobile patterns enabled for `el` (nearest `mobile` attribute up the composed tree, else the global). */
export function isMobile(el?: Element | null): boolean {
  for (let n: Element | null = el ?? null; n;) {
    const mobile = builtIn(n, 'getAttribute').call(n, 'mobile');
    if (mobile !== null) return !switchedOff(mobile);
    const parent = builtIn(n, 'parentNode');
    n = typeof ShadowRoot !== 'undefined' && parent instanceof ShadowRoot ? parent.host : builtIn(n, 'parentElement');
  }
  return state.on;
}

/** Phone viewport and native mobile patterns enabled for `el`. */
export function isCompact(el?: Element | null): boolean {
  return isPhone() && isMobile(el);
}

/** Presses a sheet leaves alone: a field, and what lies over the sheet although it is in it (a submenu, a second dialog). */
const NOT_THE_SHEET = 'input, textarea, select, [contenteditable], [role="slider"], [popover], dialog';

/**
 * Drag a bottom sheet down to dismiss it (pointer/touch). Starts from the grab handle area (top 2.5rem), or, with a
 * finger or a pen, anywhere while the sheet's content is scrolled to the top, but not on a field nor on what follows the finger itself
 * (`touch-action: none`: a signature, a colour area, a handle to sort by). Releasing past 30% of its height, or flicking
 * down quickly, calls `onDismiss`; otherwise it springs back. While a popover is open as a sheet, the page behind it is
 * held (`holdPage`): a press beside it calls `beside`, or `onDismiss` when there is none. Returns a cleanup function.
 */
export function enableSheetDrag(sheet: HTMLElement, onDismiss: () => void, opts: { enabled?: () => boolean; canDismiss?: () => boolean; beside?: () => void } = {}): () => void {
  let startX = 0;
  let startY = 0;
  let lastY = 0;
  let lastT = 0;
  let velocity = 0;
  let dragging = false;
  let pointer = -1;
  // The sheet's own `motion` (or the theme's) decides before the system setting, as it does for its CSS.
  const reduced = () => reducedMotion(sheet);

  // The path, not the parents: what scrolls may be in the sheet's shadow tree (a dialog's body) around slotted content.
  const scrollTopOf = (path: EventTarget[]) => {
    for (const el of path) {
      if (el === sheet) break;
      if (el instanceof HTMLElement && el.scrollHeight > el.clientHeight && getComputedStyle(el).overflowY !== 'visible') return el.scrollTop;
    }
    return sheet.scrollTop;
  };

  const down = (e: PointerEvent) => {
    if (e.button !== 0 || !sheet.hasAttribute('data-sheet') || (opts.enabled && !opts.enabled())) return;
    const path = e.composedPath();
    if (path.slice(0, path.indexOf(sheet)).some((n) => n instanceof Element && (n.matches(NOT_THE_SHEET) || getComputedStyle(n).touchAction === 'none'))) return;
    const r = sheet.getBoundingClientRect();
    const onHandle = e.clientY - r.top < 40;
    // A mouse marks text with the same move.
    if (!onHandle && (e.pointerType === 'mouse' || scrollTopOf(path) > 0)) return;
    startX = e.clientX;
    startY = lastY = e.clientY;
    lastT = e.timeStamp;
    velocity = 0;
    pointer = e.pointerId;
    dragging = false;
  };
  const move = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    const dy = e.clientY - startY;
    if (!dragging) {
      // Up scrolls the content, sideways is for a row in it.
      const dx = Math.abs(e.clientX - startX);
      if (dy < 6 || dx > dy) { if (dy < -6 || dx > 6) pointer = -1; return; }
      dragging = true;
      sheet.setAttribute('data-dragging', '');
      try { sheet.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    }
    const dt = Math.max(1, e.timeStamp - lastT);
    velocity = (e.clientY - lastY) / dt;
    lastY = e.clientY;
    lastT = e.timeStamp;
    sheet.style.translate = `0 ${Math.max(0, dy)}px`;
    e.preventDefault();
  };
  const up = (e: PointerEvent) => {
    if (e.pointerId !== pointer) return;
    pointer = -1;
    if (!dragging) return;
    dragging = false;
    sheet.removeAttribute('data-dragging');
    const dy = e.clientY - startY;
    // `canDismiss` may say no (a dialog with unsaved changes): the sheet then springs back instead of leaving.
    const dismiss = (dy > sheet.offsetHeight * 0.3 || (velocity > 0.6 && dy > 24)) && (!opts.canDismiss || opts.canDismiss());
    if (dismiss) {
      if (!reduced()) sheet.style.translate = '0 100%';
      setTimeout(() => { sheet.style.translate = ''; onDismiss(); }, reduced() ? 0 : 180);
    } else {
      sheet.style.translate = '';
    }
  };
  // While a finger drags the sheet, the browser must not scroll with it: it would take the finger and end the drag.
  const touch = (e: TouchEvent) => { if (dragging && e.cancelable) e.preventDefault(); };
  let release: (() => void) | undefined;
  const hold = () => {
    release?.();
    release = sheet.matches('[popover][data-sheet]:popover-open') ? holdPage(sheet, opts.beside ?? onDismiss) : undefined;
  };
  sheet.addEventListener('pointerdown', down);
  sheet.addEventListener('pointermove', move);
  sheet.addEventListener('pointerup', up);
  sheet.addEventListener('pointercancel', up);
  sheet.addEventListener('touchmove', touch, { passive: false });
  sheet.addEventListener('toggle', hold);
  // Pickers come here when they are open already.
  hold();
  return () => {
    release?.();
    sheet.removeEventListener('toggle', hold);
    sheet.removeEventListener('touchmove', touch);
    sheet.removeEventListener('pointerdown', down);
    sheet.removeEventListener('pointermove', move);
    sheet.removeEventListener('pointerup', up);
    sheet.removeEventListener('pointercancel', up);
  };
}
