import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import { byId } from '../id-ref';
import { transitionSheet } from '../transition-sheet';
import popoverCss from '../styles/popover';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { afterTask } from '../look';
import { nameHost } from '../named-host';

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
  #observer?: MutationObserver;
  static get observedAttributes() { return ['label']; }
  connectedCallback() {
    this.setAttribute('role', 'menubar');
    this.#label();
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('pointerover', this.#onOver);
    this.addEventListener('focusin', this.#onFocus);
    afterTask(this.#look);
    // A button that comes later is one of the bar's, and one that is switched off or hidden is no Tab stop.
    this.#observer ??= new MutationObserver(() => afterTask(this.#look));
    this.#observer.observe(this, { childList: true, subtree: true, attributeFilter: ['disabled', 'hidden', 'class', 'style'] });
  }
  disconnectedCallback() {
    this.#observer?.disconnect();
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('pointerover', this.#onOver);
    this.removeEventListener('focusin', this.#onFocus);
  }
  attributeChangedCallback() { this.#label(); }
  #label() { nameHost(this, this.getAttribute('label')); }

  get #all() { return [...this.querySelectorAll<HTMLButtonElement>(':scope > button')]; }
  /** The bar's own buttons that can be used: shown, and not disabled. */
  get buttons(): HTMLButtonElement[] { return this.#all.filter((b) => !b.disabled && b.checkVisibility()); }
  #menuOf(b: Element | null | undefined): HTMLElement | null {
    const id = b?.getAttribute('popovertarget');
    return byId(this, id);
  }
  #roving(active: HTMLElement | undefined) {
    // The ones that are hidden too: shown again by a style sheet, they would be a second Tab stop.
    for (const b of this.#all) {
      b.setAttribute('role', 'menuitem');
      b.setAttribute('aria-haspopup', 'menu');
      b.tabIndex = b === active ? 0 : -1;
    }
  }
  /** One Tab stop: the button used last while it can be used, else the first. */
  #look = () => {
    const buttons = this.buttons;
    const active = buttons.find((b) => b.tabIndex === 0) ?? buttons[0];
    return () => this.#roving(active);
  };
  #openMenu(): HTMLElement | null {
    return this.buttons.map((b) => this.#menuOf(b)).find((m) => m?.matches(':popover-open')) ?? null;
  }
  #show(b: HTMLButtonElement) {
    const menu = this.#menuOf(b);
    const open = this.#openMenu();
    if (!menu || open === menu) return;
    try { open?.hidePopover(); } catch { /* closed */ }
    // The menu gives the focus back to the button it belongs to.
    b.focus();
    // `source` anchors the menu to its button when opened from script.
    try { (menu.showPopover as (o?: { source: HTMLElement }) => void)({ source: b }); } catch { /* not connected */ }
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
    const rtl = getComputedStyle(this).direction === 'rtl';
    const step = e.key === 'ArrowRight' ? (rtl ? -1 : 1) : e.key === 'ArrowLeft' ? (rtl ? 1 : -1) : 0;
    // From inside an open menu, Left and Right move to the neighbouring one, unless an item opens a submenu with the
    // key or a submenu closes with it.
    const menu = target.closest<HTMLElement>('pm-menu');
    const owner = menu && (step > 0 || !menu.hasAttribute('data-submenu')) ? buttons.find((b) => this.#menuOf(b)?.contains(menu)) : undefined;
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
