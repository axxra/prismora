import { isCompact } from './sheet';
import { afterExit } from './transition';

/**
 * Positions a `popover="manual"` element (top layer: never clipped by overflow or dialogs) next to an anchor,
 * flipping above when there is no room below, and follows the anchor on scroll/resize. Returns a cleanup.
 */
export function attachBelow(popup: HTMLElement, anchor: HTMLElement, opts: {
  matchWidth?: boolean; gap?: number; align?: 'start' | 'end'; sheet?: boolean; within?: Element | undefined;
  /**
   * What makes the sheet (`sheet` on a phone) swipe down to close: `(popup) => enableSheetDrag(popup, close)`, passed
   * in so a popup that is never a sheet does not carry the gesture. Returns its cleanup.
   */
  drag?: ((popup: HTMLElement) => () => void) | undefined;
} = {}): () => void {
  let undrag: (() => void) | undefined;
  const clear = () => { for (const k of ['top', 'left', 'min-width', 'max-width', '--_room']) popup.style.removeProperty(k); };
  const place = () => {
    // Phones: pickers become bottom sheets (styled by sheet.css) instead of anchored dropdowns.
    if (opts.sheet && isCompact(popup)) {
      popup.setAttribute('data-sheet', '');
      if (opts.drag) undrag ??= opts.drag(popup);
      clear();
      return;
    }
    popup.removeAttribute('data-sheet');
    undrag?.(); undrag = undefined;
    placeBelow(popup, anchor, opts);
  };
  place();
  let frame = 0;
  const onMove = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
  addEventListener('scroll', onMove, { capture: true, passive: true });
  addEventListener('resize', onMove, { passive: true });
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onMove) : undefined;
  ro?.observe(popup);
  ro?.observe(anchor);
  // Detached (the popup closed): no placement still waiting for its frame, and none of its position left behind once
  // it has left (it stays where it was while its exit runs; opened again meanwhile, it is placed afresh).
  return () => {
    removeEventListener('scroll', onMove, { capture: true });
    removeEventListener('resize', onMove);
    ro?.disconnect();
    cancelAnimationFrame(frame);
    undrag?.(); undrag = undefined;
    afterExit(popup, () => {
      if (popup.matches(':popover-open')) return;
      clear();
      if (!popup.getAttribute('style')) popup.removeAttribute('style');
    });
    // data-sheet stays: a phone sheet still slides out with it (sheet.css).
  };
}

/** How far a popup stays from the edge of the window, and how high it is at least where there is no room (px). */
const EDGE = 8;
const LEAST = 96;

/**
 * Place a menu or popup once, with the same viewport bounds and direction as tracked popups: under its anchor where it
 * fits, else on the side with more room. It is no higher than that room (`--_room`, for its sheet) and scrolls inside,
 * so it neither covers the field that is typed in nor ends below the window, as the list of a native select.
 */
export function placeBelow(popup: HTMLElement, anchor: Element, opts: { matchWidth?: boolean; gap?: number; align?: 'start' | 'end'; within?: Element | undefined }) {
  const r = anchor.getBoundingClientRect();
  const { clientWidth: vw, clientHeight: vh } = document.documentElement;
  const gap = opts.gap ?? 4;
  if (opts.matchWidth !== false) popup.style.minWidth = `${r.width}px`;
  // Kept over `within` (an editor, say) where it fits: no wider than it, and not past its edges.
  const box = opts.within?.getBoundingClientRect();
  popup.style.maxWidth = `${Math.max(200, Math.min(vw - 16, box?.width ?? Infinity))}px`;
  const room = (side: number) => Math.floor(side - gap - EDGE);
  const above = room(r.top);
  const below = room(vh - r.bottom);
  // As high as it was let the last time, it may want more.
  const h = popup.offsetHeight;
  const cut = h >= parseFloat(popup.style.getPropertyValue('--_room'));
  const under = (h < below && !cut) || below >= above;
  popup.style.setProperty('--_room', `${Math.max(LEAST, under ? below : above)}px`);
  const top = under ? r.bottom + gap : Math.max(EDGE, r.top - gap - popup.offsetHeight);
  const w = popup.offsetWidth;
  const rtl = getComputedStyle(anchor).direction === 'rtl';
  let left = (opts.align === 'end') !== rtl ? r.right - w : r.left;
  if (box && w <= box.width) left = Math.min(Math.max(box.left, left), box.right - w);
  popup.style.top = `${Math.round(top)}px`;
  popup.style.left = `${Math.round(Math.max(EDGE, Math.min(left, vw - w - EDGE)))}px`;
}

/** The popups that move as their element said when they opened last. */
const told = new WeakSet<Element>();
/** A popup in an element's shadow root moves as the element's `transition` says (data-transition, transition.css). */
export function takeTransition(el: HTMLElement) {
  const root = el.getRootNode();
  const chosen = root instanceof ShadowRoot && root.host.getAttribute('transition');
  if (chosen) { el.dataset['transition'] = chosen; told.add(el); }
  else if (told.delete(el)) delete el.dataset['transition'];
}
/** showPopover/hidePopover that tolerate unsupported browsers and repeated calls, in the element's transition. */
export function showPopup(el: HTMLElement) {
  takeTransition(el);
  try { if (!el.matches(':popover-open')) el.showPopover(); } catch { el.style.display = 'block'; }
}
export function hidePopup(el: HTMLElement) {
  try { if (el.matches(':popover-open')) el.hidePopover(); } catch { el.style.display = 'none'; }
}
