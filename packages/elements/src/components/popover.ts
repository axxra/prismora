import { SafeHTMLElement, defineElement } from '../base';
import { fallbackPosition } from '../position';
import overlayCss from '../styles/overlay';
import popoverCss from '../styles/popover';

/**
 * Non-modal popover panel. Trigger with native `popovertarget="id"` on any button.
 * @tag pm-popover
 * @attr {'auto' | 'manual'} popover - Light-dismiss behaviour (default auto).
 * @slot - Panel content.
 * @example <button popovertarget="share">Share</button><pm-popover id="share">…</pm-popover>
 */
export class PmPopover extends SafeHTMLElement {
  connectedCallback() {
    this.classList.add('pm-popover');
    if (!this.hasAttribute('popover')) this.setAttribute('popover', 'auto');
    this.addEventListener('toggle', this.#onToggle as EventListener);
  }
  disconnectedCallback() {
    this.removeEventListener('toggle', this.#onToggle as EventListener);
  }
  #onToggle = (e: ToggleEvent) => {
    if (e.newState !== 'open') return;
    const invoker = this.id ? document.querySelector(`[popovertarget="${CSS.escape(this.id)}"]`) : null;
    if (invoker) fallbackPosition(this, invoker);
  };
}

defineElement('pm-popover', PmPopover, [overlayCss, popoverCss]);
