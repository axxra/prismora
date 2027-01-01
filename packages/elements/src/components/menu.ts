import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { ownClass } from '../own-class';
import { byId, invokerOf } from '../id-ref';
import { fallbackPosition, isPlaced, unplace } from '../position';
import { transitionSheet } from '../transition-sheet';
import overlayCss from '../styles/overlay';
import popoverCss from '../styles/popover';
import sheetCss from '../styles/sheet';
import { enableSheetDrag, isCompact } from '../sheet';
import { attributeProperties, type AttributeProps, INHERITED } from '../attribute-properties';
import { TRANSITIONS, followPopover, type TransitionEvents } from '../transition';

export interface PmMenuEvents extends TransitionEvents { 'pm-select': { item: HTMLElement; checked?: boolean | undefined } }

/**
 * Menu (role="menu") opened from a button with `popovertarget`. Arrow keys, Home/End and typeahead.
 *
 * Items: `<button role="menuitem">` or `<a role="menuitem">`. `role="menuitemcheckbox"` toggles and
 * `role="menuitemradio"` picks one within its `role="group"` (or the menu); both show a tick from `aria-checked`.
 * A submenu is a nested `<pm-menu id="x">` opened by an item with `popovertarget="x"`: it opens on hover, click and
 * Arrow Right, and closes with Arrow Left or Escape. An item with `disabled` or `aria-disabled="true"` (the one a
 * link can carry) is passed by the keys and does nothing when pressed: a disabled link does not follow its address.
 * A menu of links to places (versions, languages) marks the one you are in with `aria-current` on its link, the
 * theme's way of marking where you are (`currentMark`), in the element and in the plain-HTML `.pm-menu`. A
 * `<span class="pm-menu-note">` after an item's name sits at the end of its row: a version switcher is a button
 * showing the version and a menu of `<a role="menuitem" href="…" aria-current="true">v1.4.0<span class="pm-menu-note">Latest</span></a>`.
 * @attr {boolean} mobile - Native mobile pattern on phones: opens as a swipeable bottom sheet (inherits from ancestors such as `<html mobile>`; `mobile="false"` opts out).
 * @tag pm-menu
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How it opens and closes (default scale, from its trigger; `custom`: the app animates in `pm-open-start` and `pm-close-start`).
 * @fires pm-open-start - It is opening (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - It has opened and its enter transition has finished.
 * @fires pm-close-start - It is closing: still on screen while its exit runs.
 * @fires pm-close-end - It has closed, after its exit transition.
 * @slot - Menu items: `<button role="menuitem">`, `<a role="menuitem">`, `<hr>` separators, nested `<pm-menu>` submenus.
 * @fires pm-select - An item was chosen. `detail.checked` is there for checkbox and radio items.
 * @example <button popovertarget="m" aria-haspopup="menu">Actions</button>
 * <pm-menu id="m"><button role="menuitem">Rename</button><button role="menuitem" data-tone="danger">Delete</button></pm-menu>
 */
export class PmMenu extends SafeHTMLElement<PmMenuEvents> {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmMenuEvents;
  connectedCallback() {
    this.setAttribute('role', 'menu');
    if (!this.hasAttribute('popover')) this.setAttribute('popover', 'auto');
    // On the element itself, so they go with it. Moved in the page, it gets the same functions again: none is added twice.
    this.addEventListener('toggle', this.#onToggle);
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('click', this.#onClick);
    this.addEventListener('beforetoggle', this.#onBefore);
    this.addEventListener('pointerover', this.#onOver);
    this.toggleAttribute('data-submenu', !!this.parentElement?.closest('pm-menu'));
    this.#undrag ??= enableSheetDrag(this, () => { try { this.hidePopover(); } catch { /* closed */ } });
    this.#unfollow ??= followPopover(this, 'scale', () => this.#invoker);
  }
  #undrag?: (() => void) | undefined;
  #unfollow?: (() => void) | undefined;
  /** What it was opened with, the last time: that button shows it is open, and has the focus again after a choice. */
  #invoker: HTMLElement | null = null;
  /** Decide sheet vs anchored before the first frame, so the menu never jumps. */
  #onBefore = (e: ToggleEvent) => {
    if (e.newState !== 'open') {
      const from = this.parentElement?.closest<PmMenu>('pm-menu');
      if (from && from.#hovered === this) from.#hovered = null;
      return;
    }
    this.#invoker = 'source' in e && e.source instanceof HTMLElement ? e.source : invokerOf(this);
    // Where it was put the last time, at the pointer or beside its button, is not where it opens now.
    unplace(this);
    this.toggleAttribute('data-sheet', isCompact(this));
  };
  disconnectedCallback() {
    this.#undrag?.();
    this.#undrag = undefined;
    this.#unfollow?.();
    this.#unfollow = undefined;
  }
  /** Own items only: a submenu's items belong to the submenu. */
  get items(): HTMLElement[] {
    return [...this.querySelectorAll<HTMLElement>('[role^="menuitem"]')].filter(
      (el) => el.closest('pm-menu') === this && !isOff(el),
    );
  }
  #onToggle = (e: ToggleEvent) => {
    const inv = this.#invoker;
    inv?.setAttribute('aria-expanded', String(e.newState === 'open'));
    // A menu without a name of its own is called as what opens it: a reader says "Actions, menu", not only "menu".
    if (inv && e.newState === 'open' && !this.getAttribute('aria-label') && !this.getAttribute('aria-labelledby')) this.ariaLabelledByElements = [inv];
    if (e.newState === 'open') {
      if (!this.hasAttribute('data-sheet') && inv && !isPlaced(this)) fallbackPosition(this, inv, this.hasAttribute('data-submenu') ? 'end' : 'bottom');
      // Every item leaves the Tab order, the disabled ones too: a disabled link would otherwise be a stop for Tab.
      for (const it of this.querySelectorAll<HTMLElement>('[role^="menuitem"]')) if (it.closest('pm-menu') === this) it.tabIndex = -1;
      const { items } = this;
      (items.find((it) => it.autofocus) ?? items[0])?.focus();
    }
  };
  /** The submenu an item opens, if any. */
  #submenuOf(item: Element): PmMenu | null {
    const sub = byId(this, item.getAttribute('popovertarget'));
    return sub instanceof PmMenu && sub !== this && this.contains(sub) ? sub : null;
  }
  /** Opens a submenu from script; `source` makes its item the anchor it is positioned against, and gets the focus back. */
  #open(el: HTMLElement, source: HTMLElement) {
    if (el.matches(':popover-open')) return;
    source.focus();
    try { el.showPopover({ source }); } catch { /* not connected */ }
  }
  /** Closes a menu; the focus that was in it goes back to where it was (followPopover). */
  #close(el: HTMLElement) { try { if (el.matches(':popover-open')) el.hidePopover(); } catch { /* already closed */ } }
  /** Closes the whole chain: this menu and the menus it was opened from. */
  #closeAll() {
    for (let m: PmMenu | null = this; m; m = m.parentElement?.closest<PmMenu>('pm-menu') ?? null) this.#close(m);
  }
  /** Fine pointers: hovering a submenu item opens it; hovering another item of this menu closes open submenus. */
  #onOver = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const item = e.target instanceof Element && e.target.closest<HTMLElement>('[role^="menuitem"]');
    if (!item || item.closest('pm-menu') !== this) return;
    const sub = this.#submenuOf(item);
    for (const other of this.querySelectorAll<PmMenu>('pm-menu')) if (other !== sub && other.parentElement?.closest('pm-menu') === this) this.#close(other);
    this.#hovered = sub && !isOff(item) && !sub.matches(':popover-open') ? sub : this.#hovered === sub ? sub : null;
    if (sub && !isOff(item)) this.#open(sub, item);
  };
  /** The submenu that opened because the pointer came to its item. */
  #hovered: PmMenu | null = null;
  #onKey = (e: KeyboardEvent) => {
    const item = e.target instanceof HTMLElement && e.target;
    // Keys pressed inside a submenu are that submenu's to handle.
    if (!item || item.closest('pm-menu') !== this) return;
    const sub = this.#submenuOf(item);
    const forward = getComputedStyle(this).direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
    const back = forward === 'ArrowRight' ? 'ArrowLeft' : 'ArrowRight';
    if (sub && (e.key === forward || e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.#open(sub, item); return; }
    if (this.hasAttribute('data-submenu') && e.key === back) { e.preventDefault(); e.stopPropagation(); this.#close(this); return; }
    const items = this.items;
    const i = items.indexOf(item);
    const go = (n: number) => { e.preventDefault(); items[(n + items.length) % items.length]?.focus(); };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(items.length - 1);
    // The key goes on from the button of the first menu.
    else if (e.key === 'Tab') this.#closeAll();
    else if (e.key.length === 1 && /\S/.test(e.key)) {
      const k = e.key.toLowerCase();
      const next = [...items.slice(i + 1), ...items].find((it) => it.textContent?.trim().toLowerCase().startsWith(k));
      if (next) go(items.indexOf(next));
    }
  };
  #onClick = (e: Event) => {
    const item = e.target instanceof Element && e.target.closest<HTMLElement>('[role^="menuitem"]');
    if (!item || item.closest('pm-menu') !== this) return;
    // A disabled item does nothing, however it was reached (a click, Enter on a link that kept focus). The browser
    // only holds back a disabled button: a link marked `disabled` or `aria-disabled` would still follow its address.
    if (isOff(item)) { e.preventDefault(); return; }
    // An item that opens a submenu only does that (the browser toggles it through popovertarget). One that the pointer has
    // opened by coming to the item stays, and has the focus again that the press took to the item: the click is to open it.
    const sub = this.#submenuOf(item);
    if (sub) { if (sub === this.#hovered && sub.matches(':popover-open')) { e.preventDefault(); sub.items[0]?.focus(); } return; }
    const role = item.getAttribute('role');
    if (role === 'menuitemcheckbox') {
      const checked = item.getAttribute('aria-checked') !== 'true';
      item.setAttribute('aria-checked', String(checked));
      this.dispatchEvent(new CustomEvent<PmMenuEvents['pm-select']>('pm-select', { detail: { item, checked }, bubbles: true, composed: true }));
      return;
    }
    if (role === 'menuitemradio') {
      const group = item.closest('[role="group"]') ?? this;
      for (const r of group.querySelectorAll('[role="menuitemradio"]')) if (r.closest('pm-menu') === this) r.setAttribute('aria-checked', String(r === item));
    }
    this.dispatchEvent(new CustomEvent<PmMenuEvents['pm-select']>('pm-select', { detail: role === 'menuitemradio' ? { item, checked: true } : { item }, bubbles: true, composed: true }));
    this.#closeAll();
  };
}

/**
 * A menu item that cannot be chosen: `disabled`, `aria-disabled="true"` (the one a link can carry), or `hidden` (one
 * menu that shows other entries for each thing it opens on), itself or in a hidden group.
 */
const isOff = (el: Element) =>
  el.hasAttribute('disabled') || el.getAttribute('aria-disabled') === 'true' || el.closest('[hidden]') !== null;

const MENU_ATTRS = { mobile: INHERITED, transition: TRANSITIONS } as const;
export interface PmMenu extends AttributeProps<typeof MENU_ATTRS>, ContextProps {}
attributeProperties(PmMenu, MENU_ATTRS);
contextAttributes(PmMenu);
ownClass(PmMenu, 'pm-menu');
defineElement('pm-menu', PmMenu, [], [transitionSheet, overlayCss, popoverCss, sheetCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-menu': PmMenu;
  }
}
