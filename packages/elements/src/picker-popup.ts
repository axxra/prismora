import { attachBelow, hidePopup, showPopup } from './floating';
import { enableSheetDrag } from './sheet';

type Picker = HTMLElement & { renderRoot: ParentNode; open: boolean; hide(focus: boolean): void };

/** Escape closes the popup, and nothing around it, from the popup and from the field: a press in the field leaves it open. */
export const closeOnEscape = (host: Picker) => (e: KeyboardEvent) => {
  if (e.key !== 'Escape' || !host.open) return;
  e.preventDefault(); e.stopPropagation(); host.hide(true);
};

/** A date or time picker can be reparented while open. Its position belongs to the current connection. */
export class PickerPopup {
  #detach?: VoidFunction | undefined;
  #shown = false;
  #blur?: number | undefined;

  // Removing a focused picker can dispatch focusout before disconnectedCallback.
  // A pending blur belongs to the old placement and must never close a reattached popup.
  focusOut(host: Picker, event: FocusEvent) {
    const next = event.relatedTarget;
    if (!host.isConnected || (next instanceof Node && (host.renderRoot.contains(next) || host.contains(next)))) return;
    this.#blur ??= requestAnimationFrame(() => {
      this.#blur = undefined;
      const root = host.getRootNode();
      if (host.isConnected && 'activeElement' in root && root.activeElement !== host) host.hide(false);
    });
  }

  disconnect() {
    if (this.#blur !== undefined) cancelAnimationFrame(this.#blur);
    this.#blur = undefined;
    this.#detach?.();
    this.#detach = undefined;
  }

  /** Return true only when the public open state changed. */
  update(host: Picker) {
    if (!host.isConnected) return false;
    const popup = host.renderRoot.querySelector<HTMLElement>('.popup');
    const anchor = host.renderRoot.querySelector<HTMLElement>('.pm-input-group');
    if (!popup || !anchor) return false;
    if (host.open) {
      showPopup(popup);
      this.#detach ??= attachBelow(popup, anchor, {
        // A press beside it hands the focus to the button: in the text field a phone would bring up its keyboard.
        matchWidth: false, sheet: true, drag: (el) => enableSheetDrag(el, () => host.hide(true), { beside: () => { host.hide(false); anchor.querySelector('button')?.focus(); } }),
      });
    } else {
      this.disconnect();
      hidePopup(popup);
    }
    if (this.#shown === host.open) return false;
    this.#shown = host.open;
    return true;
  }
}
