import { SafeHTMLElement, defineElement } from '../base';
import { isCompact, isMobile } from '../sheet';
import type { PmMenu } from './menu';
import './menu';
import { attributeProperties, type AttributeProps, INHERITED } from '../attribute-properties';

export interface PmContextMenuEvents { 'pm-open': { x: number; y: number; target: EventTarget | null } }

/**
 * Context menu: right-click (or long-press, Shift+F10, the Menu key) inside this element opens the `pm-menu`
 * referenced by `menu` at the pointer. The region itself stays fully interactive.
 * @attr {boolean} mobile - Native mobile pattern on phones: opens as a swipeable bottom sheet (inherits from ancestors such as `<html mobile>`; `mobile="false"` opts out).
 * @tag pm-context-menu
 * @attr {string} menu - id of the `pm-menu` to open.
 * @attr {boolean} disabled - Use the browser's own context menu instead.
 * @slot - The region that owns the menu.
 * @fires pm-open - The menu opened.
 * @example <pm-context-menu menu="file-menu"><div>Right-click me</div></pm-context-menu>
 * <pm-menu id="file-menu"><button role="menuitem">Rename</button><button role="menuitem">Delete</button></pm-menu>
 */
export class PmContextMenu extends SafeHTMLElement {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmContextMenuEvents;
  #timer?: ReturnType<typeof setTimeout>;
  #returnFocus?: HTMLElement | null;
  connectedCallback() {
    this.style.display ||= 'block';
    this.addEventListener('contextmenu', this.#onContext);
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('pointerdown', this.#onDown);
    if (!this.hasAttribute('aria-haspopup')) this.setAttribute('aria-haspopup', 'menu');
  }
  disconnectedCallback() {
    this.removeEventListener('contextmenu', this.#onContext);
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('pointerdown', this.#onDown);
  }
  /** The `pm-menu` the `menu` attribute names, when it is on the page. */
  get menuElement(): PmMenu | null {
    const id = this.getAttribute('menu');
    return (id ? this.getRootNode() as Document | ShadowRoot : null)?.querySelector?.(`#${CSS.escape(id!)}`) as PmMenu | null ?? null;
  }
  /** The menu's `mobile` was written by this element, not by the page. */
  #carried = false;
  /** Open the menu at viewport coordinates. */
  openAt(x: number, y: number, target: EventTarget | null = this) {
    const m = this.menuElement;
    if (!m) return;
    this.#returnFocus = (this.getRootNode() as Document).activeElement as HTMLElement | null;
    try { if (m.matches(':popover-open')) m.hidePopover(); } catch { /* not open */ }
    // The menu follows the `mobile` of the context menu (its own or its ancestors'), on or off, unless it was
    // given one of its own: it stands elsewhere in the page, where its ancestors may say something else.
    if (!m.hasAttribute('mobile') || this.#carried) { this.#carried = true; m.setAttribute('mobile', isMobile(this) ? '' : 'false'); }
    if (isCompact(m)) {
      // Phones: the menu opens as a bottom action sheet (pm-menu handles it).
      m.showPopover();
      this.dispatchEvent(new CustomEvent<PmContextMenuEvents['pm-open']>('pm-open', { detail: { x, y, target }, bubbles: true, composed: true }));
      return;
    }
    m.style.position = 'fixed';
    m.style.margin = '0';
    m.style.inset = 'auto';
    m.style.left = `${x}px`;
    m.style.top = `${y}px`;
    m.showPopover();
    const r = m.getBoundingClientRect();
    const vw = document.documentElement.clientWidth;
    const vh = document.documentElement.clientHeight;
    if (r.right > vw - 8) m.style.left = `${Math.max(8, x - r.width)}px`;
    if (r.bottom > vh - 8) m.style.top = `${Math.max(8, y - r.height)}px`;
    const restore = (e: Event) => {
      if ((e as ToggleEvent).newState !== 'closed') return;
      m.removeEventListener('toggle', restore);
      if (this.#returnFocus && this.contains(this.#returnFocus) && !m.contains(document.activeElement)) this.#returnFocus.focus();
    };
    m.addEventListener('toggle', restore);
    this.dispatchEvent(new CustomEvent<PmContextMenuEvents['pm-open']>('pm-open', { detail: { x, y, target }, bubbles: true, composed: true }));
  }
  #onContext = (e: MouseEvent) => {
    const m = this.menuElement;
    if (!m || this.hasAttribute('disabled')) return;
    e.preventDefault();
    // Where the menu opens as the button goes down (Linux, macOS), Firefox and Safari count the release that follows
    // as a click outside and close it again. They decide that before the event is sent, so showing it again here stays.
    if (e.buttons) addEventListener('pointerup', () => { try { if (m.isConnected && !m.matches(':popover-open')) m.showPopover(); } catch { /* removed meanwhile */ } }, { once: true, capture: true });
    if (e.button === -1 || (e.clientX === 0 && e.clientY === 0)) { const r = (e.target as HTMLElement).getBoundingClientRect(); this.openAt(r.left + 8, r.bottom); }
    else this.openAt(e.clientX, e.clientY, e.target);
  };
  #onKey = (e: KeyboardEvent) => {
    if ((e.key === 'F10' && e.shiftKey) || e.key === 'ContextMenu') {
      if (!this.menuElement || this.hasAttribute('disabled')) return;
      e.preventDefault();
      const r = (e.target as HTMLElement).getBoundingClientRect();
      this.openAt(r.left + 8, r.top + Math.min(r.height, 32), e.target);
    }
  };
  /** Long-press on touch. */
  #onDown = (e: PointerEvent) => {
    if (e.pointerType !== 'touch') return;
    clearTimeout(this.#timer);
    const cancel = () => { clearTimeout(this.#timer); removeEventListener('pointerup', cancel); removeEventListener('pointermove', cancel); };
    this.#timer = setTimeout(() => { cancel(); this.openAt(e.clientX, e.clientY, e.target); }, 550);
    addEventListener('pointerup', cancel, { once: true });
    addEventListener('pointermove', cancel, { once: true });
  };
}

const CONTEXT_MENU_ATTRS = { mobile: INHERITED, menu: String, disabled: Boolean } as const;
export interface PmContextMenu extends AttributeProps<typeof CONTEXT_MENU_ATTRS> {}
attributeProperties(PmContextMenu, CONTEXT_MENU_ATTRS);
defineElement('pm-context-menu', PmContextMenu);

declare global {
  interface HTMLElementTagNameMap {
    'pm-context-menu': PmContextMenu;
  }
}
