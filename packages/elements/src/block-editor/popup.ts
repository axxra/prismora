import { attachBelow, hidePopup, showPopup } from '../floating';

/** Where a popup of the editor stands. */
export interface Place {
  /** An invisible box the popup is attached to: it is put where the caret, the block or the button is. */
  anchor: HTMLElement;
  /** The popup stays over this. */
  within: HTMLElement;
}

/** Open a popup under a rectangle of the window. `outside` hears of each press beside it. Gives the way to close it. */
export function openPopup(popup: HTMLElement, { anchor, within }: Place, at: DOMRect, outside: (path: EventTarget[]) => void): VoidFunction {
  anchor.style.cssText = `position:fixed;left:${at.left}px;top:${at.top}px;width:${Math.max(1, at.width)}px;height:${Math.max(1, at.height)}px`;
  showPopup(popup);
  // Under something in the end half of the editor it lines up with the end edge, so it stays over the editor.
  const box = within.getBoundingClientRect();
  const end = (at.left + at.width / 2 > box.left + box.width / 2) !== (getComputedStyle(within).direction === 'rtl');
  const detach = attachBelow(popup, anchor, { matchWidth: false, gap: 6, align: end ? 'end' : 'start', within });
  const press = (e: PointerEvent) => { const path = e.composedPath(); if (!path.includes(popup)) outside(path); };
  document.addEventListener('pointerdown', press, true);
  return () => {
    detach();
    document.removeEventListener('pointerdown', press, true);
    hidePopup(popup);
  };
}
