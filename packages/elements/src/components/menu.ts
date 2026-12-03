import { SafeHTMLElement, defineElement } from '../base';
import { fallbackPosition } from '../position';
import overlayCss from '../styles/overlay';
import popoverCss from '../styles/popover';
import sheetCss from '../styles/sheet';
import { enableSheetDrag, isCompact } from '../sheet';

/**
 * Menu (role="menu") opened from a button with `popovertarget`. Arrow keys, Home/End and typeahead.
 * Items: `<button role="menuitem">` or `<a role="menuitem">`.
 * @attr {boolean} mobile - Native mobile pattern on phones: opens as a swipeable bottom sheet (inherits from ancestors such as `<html mobile>`; `mobile="false"` opts out).
 * @tag pm-menu
 * @slot - Menu items: `<button role="menuitem">`, `<a role="menuitem">`, `<hr>` separators.
 * @fires pm-select - detail: { item }
 * @example <button popovertarget="m" aria-haspopup="menu">Actions</button>
 * <pm-menu id="m"><button role="menuitem">Rename</button><button role="menuitem" data-tone="danger">Delete</button></pm-menu>
 */
export class PmMenu extends SafeHTMLElement {
  connectedCallback() {
    this.classList.add('pm-menu');
    this.setAttribute('role', 'menu');
    if (!this.hasAttribute('popover')) this.setAttribute('popover', 'auto');
    this.addEventListener('toggle', this.#onToggle as EventListener);
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('click', this.#onClick);
    this.addEventListener('beforetoggle', this.#onBefore as EventListener);
    this.#undrag ??= enableSheetDrag(this, () => { try { this.hidePopover(); } catch { /* closed */ } });
  }
  #undrag?: () => void;
  /** Decide sheet vs anchored before the first frame, so the menu never jumps. */
  #onBefore = (e: ToggleEvent) => {
    if (e.newState !== 'open') return;
    if (isCompact(this)) {
      this.setAttribute('data-sheet', '');
      for (const k of ['top', 'left', 'right', 'bottom', 'inset', 'position'] as const) this.style[k] = '';
    } else this.removeAttribute('data-sheet');
  };
  disconnectedCallback() {
    this.#undrag?.();
    this.#undrag = undefined;
    this.removeEventListener('toggle', this.#onToggle as EventListener);
    this.removeEventListener('beforetoggle', this.#onBefore as EventListener);
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('click', this.#onClick);
  }
  get items(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>('[role^="menuitem"]')].filter(
      (el) => !el.hasAttribute('disabled') && el.getAttribute('aria-disabled') !== 'true',
    );
  }
  #invoker(): HTMLElement | null {
    return this.id ? document.querySelector<HTMLElement>(`[popovertarget="${CSS.escape(this.id)}"]`) : null;
  }
  #onToggle = (e: ToggleEvent) => {
    const inv = this.#invoker();
    inv?.setAttribute('aria-expanded', String(e.newState === 'open'));
    if (e.newState === 'open') {
      if (!this.hasAttribute('data-sheet') && inv) fallbackPosition(this, inv);
      for (const it of this.items) it.tabIndex = -1;
      this.items[0]?.focus();
    }
  };
  #onKey = (e: KeyboardEvent) => {
    const items = this.items;
    const i = items.indexOf(document.activeElement as HTMLElement);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    else if (e.key === 'Tab') this.hidePopover();
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const k = e.key.toLowerCase();
      const next = items.findIndex((it, j) => j > i && it.textContent?.trim().toLowerCase().startsWith(k));
      const wrap = items.findIndex((it) => it.textContent?.trim().toLowerCase().startsWith(k));
      const target = next >= 0 ? next : wrap;
      if (target >= 0) go(target);
    }
  };
  #onClick = (e: Event) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('[role^="menuitem"]');
    if (!item || item.hasAttribute('disabled')) return;
    if (item.getAttribute('role') === 'menuitemcheckbox') {
      item.setAttribute('aria-checked', String(item.getAttribute('aria-checked') !== 'true'));
      return;
    }
    this.dispatchEvent(new CustomEvent('pm-select', { detail: { item }, bubbles: true, composed: true }));
    this.hidePopover();
    this.#invoker()?.focus();
  };
}

defineElement('pm-menu', PmMenu, [overlayCss, popoverCss, sheetCss]);
