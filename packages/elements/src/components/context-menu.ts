import { SafeHTMLElement, defineElement, contextAttributes, type ContextProps } from '../light-element';
import { isCompact, isMobile } from '../sheet';
import type { PmMenu } from './menu';
import './menu';
import { attributeProperties, type AttributeProps, INHERITED } from '../attribute-properties';
import { placeAt } from '../position';

export interface PmContextMenuEvents { 'pm-open': { x: number; y: number; target: EventTarget | null }; 'pm-close': void }

/**
 * Context menu: right-click (or long-press, Shift+F10, the Menu key) inside this element opens the `pm-menu`
 * referenced by `menu` at the pointer. The region itself stays fully interactive.
 *
 * The click a long press ends with does not reach the region. `pm-open`'s `target` is what was pressed, so one menu
 * can serve many items (set its entries before it opens: on `contextmenu`, `keydown` and `pointerdown` in the region,
 * which reach the item first).
 * @attr {boolean} mobile - Native mobile pattern on phones: opens as a swipeable bottom sheet (inherits from ancestors such as `<html mobile>`; `mobile="false"` opts out).
 * @tag pm-context-menu
 * @attr {string} menu - id of the `pm-menu` to open.
 * @attr {boolean} disabled - Use the browser's own context menu instead.
 * @slot - The region that owns the menu.
 * @fires pm-open - The menu opened.
 * @fires pm-close - The menu it opened closed.
 * @example <pm-context-menu menu="file-menu"><div>Right-click me</div></pm-context-menu>
 * <pm-menu id="file-menu"><button role="menuitem">Rename</button><button role="menuitem">Delete</button></pm-menu>
 */
export class PmContextMenu extends SafeHTMLElement<PmContextMenuEvents> {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmContextMenuEvents;
  connectedCallback() {
    this.addEventListener('contextmenu', this.#onContext);
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('pointerdown', this.#onDown);
    if (!this.hasAttribute('aria-haspopup')) this.setAttribute('aria-haspopup', 'menu');
  }
  disconnectedCallback() {
    this.removeEventListener('contextmenu', this.#onContext);
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('pointerdown', this.#onDown);
    this.#held?.();
  }
  /** The `pm-menu` the `menu` attribute names, when it is on the page. */
  get menuElement(): PmMenu | null {
    const id = this.getAttribute('menu');
    const root: Node & Partial<ParentNode> = this.getRootNode();
    return id ? root.querySelector?.<PmMenu>(`#${CSS.escape(id)}`) ?? null : null;
  }
  /** The menu's `mobile` was written by this element, not by the page. */
  #carried = false;
  /** Open the menu at viewport coordinates. */
  openAt(x: number, y: number, target: EventTarget | null = this) {
    const m = this.menuElement;
    if (!m) return;
    try { if (m.matches(':popover-open')) m.hidePopover(); } catch { /* not open */ }
    // The menu follows the `mobile` of the context menu (its own or its ancestors'), on or off, unless it was
    // given one of its own: it stands elsewhere in the page, where its ancestors may say something else.
    if (!m.hasAttribute('mobile') || this.#carried) { this.#carried = true; m.setAttribute('mobile', isMobile(this) ? '' : 'false'); }
    this.#show(m, x, y);
    this.#opened(m, { x, y, target });
  }
  /** Show it at a point, on the side of it where there is room. On phones it is a bottom action sheet (pm-menu). */
  #show(m: PmMenu, x: number, y: number) {
    m.showPopover();
    if (isCompact(m)) return;
    placeAt(m, 0, 0);
    const { offsetWidth, offsetHeight } = m;
    const { clientWidth, clientHeight } = document.documentElement;
    placeAt(m, y + offsetHeight > clientHeight - 8 ? Math.max(8, y - offsetHeight) : y, x + offsetWidth > clientWidth - 8 ? Math.max(8, x - offsetWidth) : x);
  }
  /** Close the menu this element opened, if it is open. */
  hide() {
    const m = this.#shown;
    try { if (m?.matches(':popover-open')) m.hidePopover(); } catch { /* removed meanwhile */ }
  }
  /** The menu this element opened and that has not closed yet. */
  #shown?: PmMenu | undefined;
  /** Stops listening for the close of the menu opened last (opened again before it closed: one `pm-close`). */
  #unwatch?: (() => void) | undefined;
  #opened(m: PmMenu, detail: PmContextMenuEvents['pm-open']) {
    this.#unwatch?.();
    this.#shown = m;
    const closed = (e: ToggleEvent) => {
      if (e.newState !== 'closed') return;
      this.#unwatch?.();
      this.#shown = undefined;
      this.dispatchEvent(new CustomEvent<PmContextMenuEvents['pm-close']>('pm-close', { bubbles: true, composed: true }));
    };
    m.addEventListener('toggle', closed);
    this.#unwatch = () => { m.removeEventListener('toggle', closed); this.#unwatch = undefined; };
    this.dispatchEvent(new CustomEvent<PmContextMenuEvents['pm-open']>('pm-open', { detail, bubbles: true, composed: true }));
  }
  #onContext = (e: MouseEvent) => {
    if (!this.menuElement || this.hasAttribute('disabled')) return;
    e.preventDefault();
    // The button is still down (Linux, macOS), or the finger (Android has a long press of its own).
    const down = e.buttons || this.#held;
    this.#held?.();
    if (e.button === -1 || (e.clientX === 0 && e.clientY === 0)) { const r = (e.target instanceof Element ? e.target : this).getBoundingClientRect(); this.openAt(r.left + 8, r.bottom, e.target); }
    else if (down) this.#press(e.clientX, e.clientY, e.target);
    else this.openAt(e.clientX, e.clientY, e.target);
  };
  #onKey = (e: KeyboardEvent) => {
    if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      if (!this.menuElement || this.hasAttribute('disabled')) return;
      e.preventDefault();
      const r = (e.target instanceof Element ? e.target : this).getBoundingClientRect();
      this.openAt(r.left + 8, r.top + Math.min(r.height, 32), e.target);
    }
  };
  /**
   * Open it while the button or the finger is down. Firefox and Safari count the release that follows as a press outside
   * the menu and close it again. They decide that before the event is sent, so showing it again here stays. The click
   * that a finger's release would make on the region (a row it would open, a link it would follow) is not the reader's,
   * and Chrome closes the menu on it: without the default of `touchend` there is none.
   */
  #press(x: number, y: number, target: EventTarget | null) {
    const m = this.menuElement;
    if (!m) return;
    this.openAt(x, y, target);
    const ends = ['mouseup', 'touchend', 'touchcancel'];
    const release = (e: Event) => {
      for (const name of ends) removeEventListener(name, release, true);
      if (e.cancelable) e.preventDefault();
      if (e.type !== 'touchcancel' && m.isConnected && !m.matches(':popover-open')) this.#show(m, x, y);
    };
    for (const name of ends) addEventListener(name, release, true);
  }
  /** Ends the wait for a long press: there while a finger is down and the menu has not opened. */
  #held?: (() => void) | undefined;
  /** Long-press on touch, for the browser that has none of its own (Safari on the iPhone). */
  #onDown = (e: PointerEvent) => {
    this.#held?.();
    if (e.pointerType !== 'touch' || this.hasAttribute('disabled')) return;
    // Read now: when it is over, an event that began in a shadow tree has no target.
    const { target, clientX, clientY } = e;
    const over = new AbortController();
    const until = { signal: over.signal };
    const timer = setTimeout(() => { this.#held?.(); this.#press(clientX, clientY, target); }, 550);
    const end = () => { clearTimeout(timer); over.abort(); this.#held = undefined; };
    this.#held = end;
    addEventListener('pointerup', end, until);
    addEventListener('pointercancel', end, until);
    // No finger is quite still.
    window.addEventListener('pointermove', (to) => { if (Math.hypot(to.clientX - clientX, to.clientY - clientY) > 10) end(); }, until);
  };
}

const CONTEXT_MENU_ATTRS = { mobile: INHERITED, menu: String, disabled: Boolean } as const;
export interface PmContextMenu extends AttributeProps<typeof CONTEXT_MENU_ATTRS>, ContextProps {}
attributeProperties(PmContextMenu, CONTEXT_MENU_ATTRS);
contextAttributes(PmContextMenu);
defineElement('pm-context-menu', PmContextMenu);

declare global {
  interface HTMLElementTagNameMap {
    'pm-context-menu': PmContextMenu;
  }
}
