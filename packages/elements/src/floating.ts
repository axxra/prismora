import { isCompact } from './sheet';

/**
 * Positions a `popover="manual"` element (top layer: never clipped by overflow or dialogs) next to an anchor,
 * flipping above when there is no room below, and follows the anchor on scroll/resize. Returns a cleanup.
 */
export function attachBelow(popup: HTMLElement, anchor: HTMLElement, opts: { matchWidth?: boolean; gap?: number; align?: 'start' | 'end'; sheet?: boolean } = {}): () => void {
  const gap = opts.gap ?? 4;
  const place = () => {
    // Phones: pickers become bottom sheets (styled by sheet.css) instead of anchored dropdowns.
    if (opts.sheet && isCompact(popup)) {
      popup.setAttribute('data-sheet', '');
      for (const k of ['top', 'left', 'minWidth', 'maxWidth'] as const) popup.style[k] = '';
      return;
    }
    popup.removeAttribute('data-sheet');
    const r = anchor.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    if (opts.matchWidth !== false) popup.style.minWidth = `${r.width}px`;
    popup.style.maxWidth = `${Math.max(200, vw - 16)}px`;
    const h = popup.offsetHeight;
    const w = popup.offsetWidth;
    const below = vh - r.bottom - gap;
    const top = below >= h || below >= r.top ? r.bottom + gap : Math.max(8, r.top - gap - h);
    const rtl = getComputedStyle(anchor).direction === 'rtl';
    const alignEnd = (opts.align === 'end') !== rtl;
    let left = alignEnd ? r.right - w : r.left;
    left = Math.min(Math.max(8, left), vw - w - 8);
    popup.style.top = `${Math.round(top)}px`;
    popup.style.left = `${Math.round(left)}px`;
  };
  place();
  let frame = 0;
  const onMove = () => { cancelAnimationFrame(frame); frame = requestAnimationFrame(place); };
  addEventListener('scroll', onMove, { capture: true, passive: true });
  addEventListener('resize', onMove, { passive: true });
  const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onMove) : undefined;
  ro?.observe(popup);
  ro?.observe(anchor);
  // Detached (the popup closed): no placement still waiting for its frame, and none of its position left behind
  // (closed anchored popups do not animate out, so nothing moves).
  return () => {
    removeEventListener('scroll', onMove, { capture: true });
    removeEventListener('resize', onMove);
    ro?.disconnect();
    cancelAnimationFrame(frame);
    for (const k of ['top', 'left', 'minWidth', 'maxWidth'] as const) popup.style[k] = '';
    if (!popup.getAttribute('style')) popup.removeAttribute('style');
    // data-sheet stays: a phone sheet still slides out with it (sheet.css).
  };
}

/** showPopover/hidePopover that tolerate unsupported browsers and repeated calls. */
export function showPopup(el: HTMLElement) {
  try { if (!el.matches(':popover-open')) el.showPopover(); } catch { el.style.display = 'block'; }
}
export function hidePopup(el: HTMLElement) {
  try { if (el.matches(':popover-open')) el.hidePopover(); } catch { el.style.display = 'none'; }
}
