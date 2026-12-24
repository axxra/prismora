import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import { byId } from '../id-ref';
import { transitionSheet } from '../transition-sheet';
import popoverCss from '../styles/popover';
import { attributeProperties, type AttributeProps } from '../attribute-properties';

/**
 * Menu bar (role="menubar"): a row of buttons that each open a `<pm-menu>`, as in desktop applications.
 *
 * Arrow Left and Right move along the bar (and switch menus while one is open), Arrow Down opens the focused
 * menu, Home and End jump to the first and last button. Only one button is in the tab order.
 * @tag pm-menubar
 * @attr {string} label - Accessible name of the bar.
 * @slot - `<button popovertarget="id">` elements, each followed by its `<pm-menu id="id">`.
 * @example <pm-menubar label="Document"><button popovertarget="mb-file">File</button><pm-menu id="mb-file"><button role="menuitem">New</button></pm-menu></pm-menubar>
 */
export class PmMenubar extends SafeHTMLElement {
  static get observedAttributes() { return ['label']; }
  connectedCallback() {
    this.setAttribute('role', 'menubar');
    this.#label();
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('pointerover', this.#onOver);
    this.addEventListener('focusin', this.#onFocus);
    queueMicrotask(() => this.#roving());
  }
  disconnectedCallback() {
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('pointerover', this.#onOver);
    this.removeEventListener('focusin', this.#onFocus);
  }
  attributeChangedCallback() { this.#label(); }
  #label() { const l = this.getAttribute('label'); if (l) this.setAttribute('aria-label', l); }

  /** The bar's own buttons. */
  get buttons(): HTMLButtonElement[] {
    return [...this.querySelectorAll<HTMLButtonElement>(':scope > button')].filter((b) => !b.disabled);
  }
  #menuOf(b: Element | null | undefined): HTMLElement | null {
    const id = b?.getAttribute('popovertarget');
    return byId(this, id);
  }
  #roving(current?: HTMLElement) {
    const buttons = this.buttons;
    const active = current ?? buttons.find((b) => b.tabIndex === 0) ?? buttons[0];
    for (const b of buttons) {
      b.setAttribute('role', 'menuitem');
      b.setAttribute('aria-haspopup', 'menu');
      b.tabIndex = b === active ? 0 : -1;
    }
  }
  #openMenu(): HTMLElement | null {
    return this.buttons.map((b) => this.#menuOf(b)).find((m) => m?.matches(':popover-open')) ?? null;
  }
  #show(b: HTMLButtonElement) {
    const menu = this.#menuOf(b);
    const open = this.#openMenu();
    if (open && open !== menu) { try { open.hidePopover(); } catch { /* closed */ } }
    // `source` anchors the menu to its button when opened from script.
    try { if (menu && !menu.matches(':popover-open')) (menu.showPopover as (o?: { source: HTMLElement }) => void)({ source: b }); } catch { /* not connected */ }
  }
  #onFocus = (e: FocusEvent) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>(':scope > button');
    if (b && b.parentElement === this) this.#roving(b);
  };
  /** With one menu open, hovering another button switches to its menu. */
  #onOver = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse' || !this.#openMenu()) return;
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (b && b.parentElement === this && !b.disabled) { this.#show(b); }
  };
  #onKey = (e: KeyboardEvent) => {
    const buttons = this.buttons;
    const target = e.target as HTMLElement;
    const onBar = target.parentElement === this && target.localName === 'button';
    // From inside an open top-level menu, Left and Right move to the neighbouring menu (unless a submenu uses the key).
    const menu = target.closest<HTMLElement>('pm-menu');
    const owner = menu && !menu.hasAttribute('data-submenu') ? buttons.find((b) => this.#menuOf(b) === menu) : undefined;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    if (owner && step && !e.defaultPrevented) {
      const next = buttons[(buttons.indexOf(owner) + step + buttons.length) % buttons.length]!;
      e.preventDefault();
      this.#show(next);
      return;
    }
    if (!onBar) return;
    const i = buttons.indexOf(target as HTMLButtonElement);
    const go = (n: number) => {
      e.preventDefault();
      const b = buttons[(n + buttons.length) % buttons.length]!;
      const wasOpen = !!this.#openMenu();
      b.focus();
      if (wasOpen) this.#show(b);
    };
    if (step) go(i + step);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(buttons.length - 1);
    else if (e.key === 'ArrowDown') { e.preventDefault(); this.#show(target as HTMLButtonElement); }
  };
}

const MENUBAR_ATTRS = { label: String } as const;
export interface PmMenubar extends AttributeProps<typeof MENUBAR_ATTRS>, ContextProps {}
attributeProperties(PmMenubar, MENUBAR_ATTRS);
contextAttributes(PmMenubar);
ownClass(PmMenubar, 'pm-menubar');
defineElement('pm-menubar', PmMenubar, [], [transitionSheet, popoverCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-menubar': PmMenubar;
  }
}
