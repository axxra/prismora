import { watchLanguage } from '../watch-ancestors';
import { msg as translate } from '../messages';
import { SafeHTMLElement, defineElement } from '../light-element';
import { reducedMotion } from '../reduced-motion';
import sortableCss from '../styles/sortable';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { flip } from '../motion/index';

export interface PmSortableEvents { 'pm-reorder': { order: string[]; from: number; to: number } }

/**
 * List whose rows can be reordered by dragging or with the keyboard.
 *
 * Drag rows with a pointer (from a `[data-handle]` if present, else the whole row), or with the keyboard: focus a
 * row, Space to pick it up, ↑/↓ to move, Space to drop, Esc to cancel. Moves are announced. Children keep their own
 * markup; `value` lists their `data-value`s in order.
 * @tag pm-sortable
 * @attr {string} label - Accessible name of the list.
 * @attr {boolean} disabled - Turn reordering off.
 * @slot - Rows (any elements; give each a `data-value`).
 * @fires pm-reorder - Order changed.
 * @example <pm-sortable label="Priorities"><div data-value="a">Alpha</div><div data-value="b">Beta</div><div data-value="c">Gamma</div></pm-sortable>
 */
export class PmSortable extends SafeHTMLElement<PmSortableEvents> {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmSortableEvents;
  #grabbed: HTMLElement | null = null;
  #start = -1;
  #live?: HTMLElement | undefined;
  #mo?: MutationObserver | undefined;
  #moving = false;
  static observedAttributes = ['label'];
  /** The name this element gave itself: one written in the markup (`aria-label`) is left alone. */
  #named: string | null = null;
  attributeChangedCallback() { if (this.isConnected) this.#label(); }
  #label() {
    if (this.hasAttribute('aria-label') && this.getAttribute('aria-label') !== this.#named) return;
    this.#named = this.getAttribute('label');
    if (this.#named) this.setAttribute('aria-label', this.#named); else this.removeAttribute('aria-label');
  }
  #unwatch?: VoidFunction;
  connectedCallback() {
    this.#unwatch = watchLanguage(this, () => this.#prepare());
    this.classList.add('pm-sortable');
    this.setAttribute('role', 'list');
    this.#label();
    this.#live ??= Object.assign(document.createElement('span'), { className: 'pm-visually-hidden' });
    this.#live.setAttribute('aria-live', 'assertive');
    this.#live.setAttribute('data-sortable-live', '');
    // Fixed at the top-left corner: an offset-less absolute box keeps its static position, which inside a horizontal
    // scroller can sit far outside the viewport and widen the page.
    this.#live.style.cssText = 'position:fixed;inset:0 auto auto 0;inline-size:1px;block-size:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap';
    if (!this.#live.isConnected) this.after(this.#live);
    this.#prepare();
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('pointerdown', this.#onPointer);
    this.addEventListener('focusout', this.#onBlur);
    this.#mo ??= new MutationObserver(() => this.#prepare());
    this.#mo.observe(this, { childList: true });
  }
  disconnectedCallback() { this.#unwatch?.();
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('pointerdown', this.#onPointer);
    this.removeEventListener('focusout', this.#onBlur);
    this.#live?.remove();
    this.#mo?.disconnect();
  }
  get items(): HTMLElement[] { return [...this.children].filter((c): c is HTMLElement => c instanceof HTMLElement && !c.hasAttribute('data-sortable-live')); }
  /** `data-value`s (or text) of the rows in order. */
  get value(): string[] { return this.items.map((i) => i.dataset['value'] ?? i.textContent?.trim() ?? ''); }
  #name(el: HTMLElement) { return el.getAttribute('aria-label') ?? el.textContent?.trim().replace(/\s+/g, ' ') ?? ''; }
  #say(msg: string) { if (this.#live) { this.#live.textContent = ''; setTimeout(() => { if (this.#live) this.#live.textContent = msg; }, 30); } }
  #prepare() {
    const items = this.items;
    items.forEach((el, i) => {
      el.setAttribute('role', 'listitem');
      el.classList.add('pm-sortable-item');
      if (!el.hasAttribute('tabindex')) el.tabIndex = 0;
      el.setAttribute('aria-roledescription', translate(this, 'sortable item'));
      el.setAttribute('aria-posinset', String(i + 1));
      el.setAttribute('aria-setsize', String(items.length));
    });
  }
  #emit(from: number, to: number) {
    this.#prepare();
    if (from !== to) this.dispatchEvent(new CustomEvent<PmSortableEvents['pm-reorder']>('pm-reorder', { detail: { order: this.value, from, to }, bubbles: true, composed: true }));
  }
  #move(el: HTMLElement, to: number) {
    const items = this.items.filter((i) => i !== el);
    const ref = items[to] ?? items.at(-1)?.nextSibling ?? null;
    const hadFocus = el.contains(document.activeElement);
    this.#moving = true;
    // moveBefore keeps focus and element state where supported.
    const host = this as unknown as { moveBefore?: ((n: Node, r: Node | null) => void) | undefined };
    // The items it passes glide out of its way (none where motion is reduced).
    void flip(this.items.filter((i) => i !== el), () => { if (host.moveBefore) host.moveBefore(el, ref); else this.insertBefore(el, ref); });
    if (hadFocus) el.focus();
    this.#moving = false;
  }
  #drop(cancel = false) {
    const el = this.#grabbed;
    if (!el) return;
    if (cancel) this.#move(el, this.#start);
    el.removeAttribute('data-grabbed');
    this.#grabbed = null;
    const to = this.items.indexOf(el);
    this.#say(cancel ? translate(this, '{name} returned to position {n}.', { name: this.#name(el), n: this.#start + 1 }) : translate(this, '{name} dropped at position {n} of {total}.', { name: this.#name(el), n: to + 1, total: this.items.length }));
    if (!cancel) this.#emit(this.#start, to);
  }
  #onBlur = (e: FocusEvent) => { if (!this.#moving && this.#grabbed && !this.contains(e.relatedTarget as Node)) this.#drop(); };
  #onKey = (e: KeyboardEvent) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.pm-sortable-item');
    if (!el || el.parentElement !== this || this.hasAttribute('disabled')) return;
    if (e.target !== el && (e.key === ' ' || e.key === 'Enter')) return; // controls inside the row
    const items = this.items;
    const i = items.indexOf(el);
    if (e.key === ' ' || (e.key === 'Enter' && this.#grabbed)) {
      e.preventDefault();
      if (this.#grabbed) { this.#drop(); return; }
      this.#grabbed = el; this.#start = i;
      el.setAttribute('data-grabbed', '');
      this.#say(translate(this, '{name} grabbed, position {n} of {total}. Use arrow keys to move, Space to drop, Escape to cancel.', { name: this.#name(el), n: i + 1, total: items.length }));
    } else if (e.key === 'Escape' && this.#grabbed) { e.preventDefault(); this.#drop(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      if (this.#grabbed === el) { if (j !== i) { this.#move(el, j); this.#prepare(); this.#say(translate(this, 'Moved to position {n} of {total}.', { n: j + 1, total: items.length })); } }
      else items[j]?.focus();
    }
  };
  #onPointer = (e: PointerEvent) => {
    if (e.button !== 0 || this.hasAttribute('disabled')) return;
    const el = (e.target as HTMLElement).closest<HTMLElement>('.pm-sortable-item');
    if (!el || el.parentElement !== this) return;
    const handle = el.querySelector('[data-handle]');
    if (handle ? !handle.contains(e.target as Node) : (e.target as HTMLElement).closest('button, a, input, select, textarea, [contenteditable]')) return;
    e.preventDefault();
    const from = this.items.indexOf(el);
    const startY = e.clientY;
    let moved = false;
    el.setPointerCapture(e.pointerId);
    const move = (ev: PointerEvent) => {
      if (!moved && Math.abs(ev.clientY - startY) < 4) return;
      if (!moved) { moved = true; el.setAttribute('data-dragging', ''); }
      const others = this.items.filter((x) => x !== el);
      const idx = others.findIndex((o) => { const r = o.getBoundingClientRect(); return ev.clientY < r.top + r.height / 2; });
      const to = idx < 0 ? others.length : idx;
      if (to !== this.items.indexOf(el)) {
        const before = new Map(this.items.map((x) => [x, x.getBoundingClientRect().top]));
        this.#move(el, to);
        // FLIP the rows that shifted.
        if (!reducedMotion(this)) for (const x of this.items) {
          if (x === el) continue;
          const dy = before.get(x)! - x.getBoundingClientRect().top;
          if (dy) x.animate([{ translate: `0 ${dy}px` }, { translate: '0 0' }], { duration: 160, easing: 'ease-out' });
        }
      }
    };
    const up = () => {
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', up);
      el.removeAttribute('data-dragging');
      if (moved) { this.#emit(from, this.items.indexOf(el)); this.#say(translate(this, '{name} moved to position {n}.', { name: this.#name(el), n: this.items.indexOf(el) + 1 })); }
    };
    el.addEventListener('pointermove', move);
    el.addEventListener('pointerup', up);
    el.addEventListener('pointercancel', up);
  };
}

const SORTABLE_ATTRS = { label: String, disabled: Boolean } as const;
export interface PmSortable extends AttributeProps<typeof SORTABLE_ATTRS> {}
attributeProperties(PmSortable, SORTABLE_ATTRS);
defineElement('pm-sortable', PmSortable, [sortableCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-sortable': PmSortable;
  }
}
