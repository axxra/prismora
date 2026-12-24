import { watchLanguage } from '../watch-ancestors';
import { msg as translate } from '../messages';
import { SafeHTMLElement, defineElement } from '../light-element';
import { ownClass } from '../own-class';
import { say } from '../announce';
import { controlOf } from '../control-of';
import { PickUp } from '../pick-up';
import sortableCss from '../styles/sortable';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { flip } from '../motion/index';
import { tunable } from '../tuned';
import { holdsFocus } from '../focused';

export interface PmSortableEvents { 'pm-reorder': { order: string[]; from: number; to: number } }

/**
 * List whose rows can be reordered by dragging or with the keyboard.
 *
 * Drag rows with a pointer (from a `[data-handle]` if present, else the whole row), or with the keyboard: focus a
 * row, Space to pick it up, ↑/↓ to move, Space to drop, Esc to cancel. A finger that swipes over the rows scrolls the
 * page: it picks a row up by holding still for a moment, or at once by its `[data-handle]`. Give the rows a handle: a
 * press on it, then on the row whose place it takes, moves a row without a drag. Moves are announced.
 * Children keep their own markup, and controls in a row their own clicks and keys; `value` lists their `data-value`s
 * in order.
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
    this.setAttribute('role', 'list');
    this.#label();
    this.#mo ??= new MutationObserver(() => this.#prepare());
    this.#mo.observe(this, { childList: true });
    this.#prepare();
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('pointerdown', this.#onPointer);
    this.addEventListener('click', this.#onClick);
    this.addEventListener('touchmove', this.#drag.touchmove, this.#drag.touchmove);
    this.addEventListener('focusout', this.#onBlur);
  }
  disconnectedCallback() { this.#unwatch?.();
    this.#drag.cancel();
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('pointerdown', this.#onPointer);
    this.removeEventListener('click', this.#onClick);
    this.removeEventListener('focusout', this.#onBlur);
    this.#mo?.disconnect();
  }
  get items(): HTMLElement[] { return [...this.children].filter((c): c is HTMLElement => c instanceof HTMLElement); }
  /** `data-value`s (or text) of the rows in order. */
  get value(): string[] { return this.items.map((i) => i.dataset['value'] ?? i.textContent?.trim() ?? ''); }
  #name(el: HTMLElement) { return el.getAttribute('aria-label') ?? el.textContent?.trim().replace(/\s+/g, ' ') ?? ''; }
  #say(msg: string) { say(this, msg, true); }
  #prepare() {
    const items = this.items;
    items.forEach((el, i) => {
      el.setAttribute('role', 'listitem');
      // The page may write the row's `class` anew: watched, and added only where it is gone.
      if (!el.classList.contains('pm-sortable-item')) el.classList.add('pm-sortable-item');
      this.#mo?.observe(el, { attributes: true, attributeFilter: ['class'] });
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
    const hadFocus = holdsFocus(el);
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
    this.#grabbed = null;
    el.removeAttribute('data-grabbed');
    el.removeAttribute('data-dragging');
    if (el.parentElement !== this) return; // The page took the row away meanwhile.
    if (cancel) this.#move(el, this.#start);
    const to = this.items.indexOf(el);
    this.#say(cancel ? translate(this, '{name} returned to position {n}.', { name: this.#name(el), n: this.#start + 1 }) : translate(this, '{name} dropped at position {n} of {total}.', { name: this.#name(el), n: to + 1, total: this.items.length }));
    if (!cancel) this.#emit(this.#start, to);
  }
  #onBlur = (e: FocusEvent) => { if (!this.#moving && this.#grabbed && !this.contains(e.relatedTarget as Node)) this.#drop(); };
  /** The row of this list that an event is for, while it can be put in order. */
  #rowOf(e: Event) {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.pm-sortable-item');
    return el?.parentElement === this && !this.hasAttribute('disabled') ? el : null;
  }
  /** Hold a row, to be put down without a drag: with the arrow keys, or (`tap`: by its handle) with a press on another row. */
  #hold(el: HTMLElement, tap: boolean) {
    const items = this.items;
    this.#grabbed = el; this.#start = items.indexOf(el);
    el.setAttribute('data-grabbed', '');
    const at = { name: this.#name(el), n: this.#start + 1, total: items.length };
    this.#say(tap ? translate(this, '{name} grabbed, position {n} of {total}. Press another row to put it there.', at)
      : translate(this, '{name} grabbed, position {n} of {total}. Use arrow keys to move, Space to drop, Escape to cancel.', at));
  }
  /** A press on a handle holds its row, the next one puts it in the place of the row that was pressed. */
  #onClick = (e: Event) => {
    const el = this.#rowOf(e);
    const handle = el && (e.target as Element).closest('[data-handle]');
    // A button in the handle, as in the row, is no handle itself.
    if (!el || controlOf(e, handle ?? el)) return;
    const held = this.#grabbed;
    if (held) { if (held !== el && held.parentElement === this) this.#move(held, this.items.indexOf(el)); this.#drop(); }
    else if (handle) this.#hold(el, true);
  };
  #onKey = (e: KeyboardEvent) => {
    const el = this.#rowOf(e);
    if (!el || e.target !== el) return; // A control in the row keeps its keys.
    const items = this.items;
    const i = items.indexOf(el);
    if (e.key === ' ' || (e.key === 'Enter' && this.#grabbed)) {
      e.preventDefault();
      if (this.#grabbed) this.#drop(); else this.#hold(el, false);
    } else if (e.key === 'Escape' && this.#grabbed) { e.preventDefault(); this.#drop(true); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Home' || e.key === 'End') {
      e.preventDefault();
      const j = e.key === 'Home' ? 0 : e.key === 'End' ? items.length - 1 : Math.max(0, Math.min(items.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)));
      if (this.#grabbed === el) { if (j !== i) { this.#move(el, j); this.#prepare(); this.#say(translate(this, 'Moved to position {n} of {total}.', { n: j + 1, total: items.length })); } }
      else items[j]?.focus();
    }
  };
  #pressed?: HTMLElement;
  #drag = new PickUp({
    lift: () => {
      const el = this.#pressed;
      if (!el || el.parentElement !== this || this.#grabbed) return false;
      this.#grabbed = el;
      this.#start = this.items.indexOf(el);
      el.setAttribute('data-dragging', '');
      return true;
    },
    move: (_x, y) => {
      const el = this.#grabbed;
      if (!el) return;
      const others = this.items.filter((x) => x !== el);
      const at = others.findIndex((o) => { const r = o.getBoundingClientRect(); return y < r.top + r.height / 2; });
      const to = at < 0 ? others.length : at;
      if (to !== this.items.indexOf(el)) this.#move(el, to);
    },
    end: (dropped) => this.#drop(!dropped),
  });
  #onPointer = (e: PointerEvent) => {
    const el = this.#rowOf(e);
    if (!el) return;
    const handle = el.querySelector('[data-handle]');
    const control = controlOf(e, el);
    // A label may be all there is in a row: it drags too, and its click still reaches its field.
    if (handle ? !handle.contains(e.target as Node) : control && control.localName !== 'label') return;
    this.#pressed = el;
    this.#drag.down(e, handle ? true : undefined);
  };
}

const SORTABLE_ATTRS = { label: String, disabled: Boolean } as const;
export interface PmSortable extends AttributeProps<typeof SORTABLE_ATTRS> {}
attributeProperties(PmSortable, SORTABLE_ATTRS);
ownClass(PmSortable, 'pm-sortable');
tunable(PmSortable);
defineElement('pm-sortable', PmSortable, [], [sortableCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-sortable': PmSortable;
  }
}
