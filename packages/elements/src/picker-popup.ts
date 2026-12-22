import { attachBelow, hidePopup, showPopup } from './floating';
import { enableSheetDrag } from './sheet';

/** A date or time picker can be reparented while open. Its position belongs to the current connection. */
export class PickerPopup {
  #detach?: VoidFunction | undefined;
  #shown = false;

  disconnect() {
    this.#detach?.();
    this.#detach = undefined;
  }

  /** Return true only when the public open state changed. */
  update(host: HTMLElement & { renderRoot: ParentNode; open: boolean; hide(focus: boolean): void }) {
    if (!host.isConnected) return false;
    const popup = host.renderRoot.querySelector<HTMLElement>('.popup');
    const anchor = host.renderRoot.querySelector<HTMLElement>('.pm-input-group');
    if (!popup || !anchor) return false;
    if (host.open) {
      showPopup(popup);
      this.#detach ??= attachBelow(popup, anchor, {
        matchWidth: false, sheet: true, drag: (el) => enableSheetDrag(el, () => host.hide(true)),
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
