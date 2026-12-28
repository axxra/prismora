import { jsonList } from '../attribute-properties';
import { closestTarget } from '../id-ref';
import type { On } from '../listener';
import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { flip } from '../motion/index';
import { repeat } from 'lit/directives/repeat.js';
import { PmElement, defineElement, type Tone } from '../base';
import badgeCss from '../styles/badge';
import kanbanCss from '../styles/kanban';
import { controlOf } from '../control-of';
import { lineIcon } from '../named-icon';
import { GRIP, PLUS } from '../shapes';
import { PickUp } from '../pick-up';
import { initials } from '../utils/format';

export interface KanbanColumn {
  id: string;
  title: string;
  /** Colour of the dot beside the title. */
  tone?: Tone | undefined;
  /** Work-in-progress limit: the count turns red above it. Cards can still be dropped. */
  limit?: number | undefined;
}
export interface KanbanItem {
  id: string;
  /** Id of the column the card is in. */
  column: string;
  title: string;
  /** A line or two under the title. */
  text?: string | undefined;
  tags?: (string | { label: string; tone?: Tone })[];
  /** Name of the owner; shown as initials. */
  assignee?: string | undefined;
  /** Short text at the foot: an amount, a date, a ticket number. */
  meta?: string | undefined;
  /** A coloured edge, e.g. `danger` for blocked. */
  tone?: Tone | undefined;
}
export interface KanbanMove {
  id: string;
  item: KanbanItem;
  from: { column: string; index: number };
  to: { column: string; index: number };
  /** All cards in their new order. */
  items: KanbanItem[];
}

const list = <T>(fallback: T[]) => ({ fromAttribute: (v: string | null): T[] => jsonList(v, fallback) });

export interface PmKanbanEvents {
  'pm-move': KanbanMove;
  'pm-select': { id: string; item: KanbanItem };
  'pm-add': { column: string };
}

/**
 * Kanban board: columns of cards that people move between stages, for a sales pipeline, tasks or hiring.
 *
 * Give it `columns` and `items`; it draws the cards, so it works the same in every framework. Drag a card with the
 * mouse, or press and hold it on a touch screen. Without a drag: press the card's button, then the column or the card
 * whose place it takes. With the keyboard: Space picks a card up, the arrow keys move it
 * within and between columns, Space drops it and Escape puts it back; every step is announced. Enter or a click
 * opens a card (`pm-select`). A move fires `pm-move` first: call `preventDefault()` to refuse it (then nothing
 * changes), otherwise the board reorders itself and `detail.items` is the new list to save. Until then `items` stays
 * as it is, and new `items` may come at any time: a card that is held stays held.
 * @tag pm-kanban
 * @fires pm-move - A card was dropped in a new place (cancelable).
 * @fires pm-select - A card was opened.
 * @fires pm-add - The add button of a column was pressed (with `addable`).
 * @csspart base - The scrolling row of columns.
 * @csspart column - A column.
 * @csspart card - A card.
 * @cssprop --pm-kanban-column - Smallest width of a column (default 17rem).
 * @cssprop --pm-kanban-height - Greatest height of a column's list; longer lists scroll.
 * @example <pm-kanban label="Tasks" columns='[{"id":"todo","title":"To do"},{"id":"doing","title":"In progress","limit":2},{"id":"done","title":"Done","tone":"success"}]' items='[{"id":"1","column":"todo","title":"Write the brief"},{"id":"2","column":"doing","title":"Design the page","assignee":"Ada Lovelace"}]'></pm-kanban>
 */
export class PmKanban extends PmElement<PmKanbanEvents> {
  static override componentName = 'kanban';
  static override styles = [...PmElement.styles, toneCss, badgeCss, kanbanCss, css`:host { display: block; min-inline-size: 0; inline-size: 100%; contain: inline-size; } .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }`];
  static override properties: PropertyDeclarations = {
    columns: { type: Array, converter: list<KanbanColumn>([]) }, items: { type: Array, converter: list<KanbanItem>([]) }, label: {},
    addable: { type: Boolean }, disabled: { type: Boolean, reflect: true }, emptyText: { attribute: 'empty-text' }, headingLevel: { type: Number, attribute: 'heading-level' },
    _drop: { state: true }, _held: { state: true }, _say: { state: true },
  };
  /** The stages, in order: `[{ id, title, tone?, limit? }]`. */
  declare columns: KanbanColumn[];
  /** The cards: `[{ id, column, title, text?, tags?, assignee?, meta?, tone? }]`. Their order is the order in each column. */
  declare items: KanbanItem[];
  /** Accessible name of the board, e.g. "Sales pipeline". */
  declare label?: string | undefined;
  /** Show an add button in each column header. */
  declare addable: boolean;
  /** Cards cannot be moved (they can still be opened). */
  declare disabled: boolean;
  /** Text of a column without cards (default "Nothing here"). */
  declare emptyText?: string | undefined;
  /** Heading level of the column titles, 1 to 6 (default 3). */
  declare headingLevel?: number | undefined;
  declare _drop: { id: string; column: string; index: number; size: number } | null;
  /** The card that was picked up without a drag, and where it would land now. `tap`: with its button, so the next press puts it down. */
  declare _held: { id: string; column: string; index: number; tap: boolean } | null;
  declare _say: string;

  #press?: { id: string; dx: number; dy: number; el: HTMLElement } | undefined;
  #ghost?: HTMLElement | undefined;

  constructor() {
    super();
    this.columns = []; this.items = []; this.addable = false; this.disabled = false;
    this._drop = null; this._held = null; this._say = '';
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#drag.cancel();
    this._held = null;
  }

  #of(column: string, items = this.items) { return items.filter((i) => i.column === column); }
  #where(id: string, items = this.items) {
    const item = items.find((i) => i.id === id);
    return item ? { item, column: item.column, index: this.#of(item.column, items).indexOf(item) } : undefined;
  }
  #title(column: string) { return this.columns.find((c) => c.id === column)?.title ?? column; }

  /** The list with one card put at `index` of `column`. */
  #placed(id: string, column: string, index: number, items = this.items): KanbanItem[] {
    const item = items.find((i) => i.id === id);
    if (!item) return items;
    const rest = items.filter((i) => i.id !== id);
    const moved = { ...item, column };
    const siblings = rest.filter((i) => i.column === column);
    const next = siblings[index];
    const last = siblings.at(-1);
    const at = next ? rest.indexOf(next) : last ? rest.indexOf(last) + 1 : rest.length;
    return [...rest.slice(0, at), moved, ...rest.slice(at)];
  }

  /** Ask, then apply. */
  #commit(id: string, column: string, index: number): boolean {
    const before = this.items;
    const from = this.#where(id);
    const items = this.#placed(id, column, index);
    const to = this.#where(id, items);
    if (!from || !to || !this.columns.some(c => c.id === column) || (from.column === to.column && from.index === to.index)) return false;
    const detail: KanbanMove = { id, item: to.item, from: { column: from.column, index: from.index }, to: { column: to.column, index: to.index }, items };
    if (!this.emit('pm-move', detail, { cancelable: true })) return false;
    if (this.items !== before) return true;
    // The other cards glide to their new places (none where motion is reduced).
    void flip(this.renderRoot.querySelectorAll('.pm-kanban-card'), () => { this.items = items; return this.updateComplete.then(() => undefined); });
    return true;
  }

  /** Move a card from your own code; fires `pm-move` like a drag. Returns false when a listener refused it. */
  move(id: string, column: string, index = Number.MAX_SAFE_INTEGER): boolean { return this.#commit(id, column, index); }

  // ---- Pointer ----
  #down = (e: On<HTMLElement, PointerEvent>, item: KanbanItem) => {
    if (this.disabled || this._held) return;
    const el = e.currentTarget;
    const r = el.getBoundingClientRect();
    this.#press = { id: item.id, dx: e.clientX - r.left, dy: e.clientY - r.top, el };
    this.#drag.down(e);
  };
  #drag = new PickUp({
    lift: () => this.#lift(),
    move: (x, y) => this.#follow(x, y),
    end: (dropped) => {
      const drop = this._drop;
      this.#ghost?.remove();
      this.#ghost = undefined;
      this._drop = null;
      if (!drop) return;
      const label = this.#where(drop.id)?.item.title ?? translate(this, 'Card');
      if (!dropped) this._say = translate(this, '{label} put back.', { label });
      else if (this.#commit(drop.id, drop.column, drop.index)) this._say = translate(this, '{label} moved to {column}.', { label, column: this.#title(drop.column) });
    },
  });

  #lift() {
    const p = this.#press;
    const at = p && this.#where(p.id);
    if (!at) return false;
    const r = p.el.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'pm-kanban-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.append(p.el.cloneNode(true));
    ghost.style.inlineSize = `${r.width}px`;
    this.renderRoot.append(ghost);
    try { ghost.popover = 'manual'; ghost.showPopover(); } catch { /* no top layer: it stays a fixed box */ }
    this.#ghost = ghost;
    this._drop = { id: p.id, column: at.column, index: at.index, size: r.height };
    return true;
  }

  #follow(x: number, y: number) {
    const p = this.#press;
    if (!p || !this.#ghost) return;
    this.#ghost.style.left = `${x - p.dx}px`;
    this.#ghost.style.top = `${y - p.dy}px`;
    // The column under the pointer (or the nearest one), then the place between its cards.
    const columns = [...this.renderRoot.querySelectorAll<HTMLElement>('.pm-kanban-column')];
    let best: HTMLElement | undefined; let gap = Infinity;
    for (const c of columns) {
      const r = c.getBoundingClientRect();
      const d = x < r.left ? r.left - x : x > r.right ? x - r.right : 0;
      if (d < gap) { gap = d; best = c; }
    }
    if (!best || !this._drop) return;
    const cards = [...best.querySelectorAll<HTMLElement>('.pm-kanban-card:not([data-source])')];
    let index = 0;
    for (const c of cards) { const r = c.getBoundingClientRect(); if (y > r.top + r.height / 2) index++; }
    const column = best.dataset['column'] ?? '';
    if (column !== this._drop.column || index !== this._drop.index) this._drop = { ...this._drop, column, index };
    // Near a side edge the board scrolls.
    const board = this.renderRoot.querySelector<HTMLElement>('.pm-kanban');
    if (board) {
      const r = board.getBoundingClientRect();
      if (x < r.left + 48) board.scrollLeft -= 14; else if (x > r.right - 48) board.scrollLeft += 14;
    }
  }

  // ---- Without a drag: keys, or a press on the card's button and one on a place ----
  /** The cards as they are drawn: one that is held stands where it would land. `items` has it there once it is put down. */
  get #drawn() { const held = this._held; return held ? this.#placed(held.id, held.column, held.index) : this.items; }
  /** The other cards of the column: the places in it are one before each of them, and one after the last. */
  #others(id: string, column: string) { return this.#of(column).filter((i) => i.id !== id); }
  /** The id of the card that has the focus. */
  #focused() { return this.shadowRoot?.activeElement?.closest<HTMLElement>('.pm-kanban-card')?.dataset['id']; }

  /** New cards while one is held: it stays before the card it stands before, or last. It is held no more when it is gone itself. */
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    const held = this._held;
    if (!held) return;
    if (this.disabled || !this.#where(held.id) || !this.columns.some((c) => c.id === held.column)) this._held = null;
    else if (changed.has('items')) {
      const next = this.#of(held.column, this.#placed(held.id, held.column, held.index, changed.get('items')))[held.index + 1];
      const others = this.#others(held.id, held.column);
      const at = next ? others.findIndex((i) => i.id === next.id) : others.length;
      this._held = { ...held, index: at < 0 ? Math.min(held.index, others.length) : at };
    }
  }
  /** A card that is drawn in another place keeps the focus: nobody left it. */
  protected override update(changed: PropertyValues<this>) {
    const id = this.hasUpdated ? this.#focused() : undefined;
    super.update(changed);
    if (id !== undefined && this.#focused() !== id) this.renderRoot.querySelector<HTMLElement>(`.pm-kanban-card[data-id="${CSS.escape(id)}"]`)?.focus();
  }
  #hold({ id, title: label }: KanbanItem, tap: boolean) {
    const at = this.#where(id);
    if (!at) return;
    this._held = { id, column: at.column, index: at.index, tap };
    this._say = tap ? translate(this, 'Picked up {label}. Press a column or a card to put it there.', { label })
      : translate(this, 'Picked up {label}. {column}, position {n} of {total}. Arrow keys move it, Space drops it, Escape cancels.', { label, column: this.#title(at.column), n: at.index + 1, total: this.#of(at.column).length });
  }
  #putBack(label: string) {
    this._held = null;
    this._say = translate(this, '{label} put back.', { label });
  }
  /** The button of a card. The card takes the focus, so its keys work from here too. */
  #pick(e: On<Element>, item: KanbanItem) {
    // Another card is held with the keyboard: it stays where it was moved to, as when the focus leaves it.
    if (this._held?.tap === false && this._held.id !== item.id) this.#dropHeld();
    e.currentTarget.closest<HTMLElement>('.pm-kanban-card')?.focus();
    if (this._held?.id === item.id) this.#putBack(item.title); else this.#hold(item, true);
  }
  /** A press in a column while a card is held by its button: it takes the place of the card that was pressed, or the last one. */
  #place(e: Event, column: string) {
    const held = this._held;
    const over = closestTarget(e, '.pm-kanban-card')?.dataset['id'];
    if (!held?.tap || over === held.id || controlOf(e, e.currentTarget)) return;
    const index = this.#of(column, this.#drawn).findIndex((i) => i.id === over);
    this._held = { ...held, column, index: index < 0 ? this.#others(held.id, column).length : index };
    this.#dropHeld();
  }
  #key = (e: KeyboardEvent, item: KanbanItem) => {
    if (e.target !== e.currentTarget) return;
    const held = this._held?.id === item.id ? this._held : null;
    if (e.key === 'Enter' && !held) { this.emit('pm-select', { id: item.id, item }); return; }
    if (this.disabled) return;
    if (e.key === ' ') {
      e.preventDefault();
      if (held) this.#dropHeld(); else this.#hold(item, false);
      return;
    }
    if (!held) return;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      this.#putBack(item.title);
      return;
    }
    let { column, index } = held;
    if (e.key === 'ArrowUp') index = Math.max(0, index - 1);
    else if (e.key === 'ArrowDown') index++;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const rtl = getComputedStyle(this).direction === 'rtl';
      const next = this.columns[this.columns.findIndex((c) => c.id === column) + ((e.key === 'ArrowRight') !== rtl ? 1 : -1)];
      if (!next) return;
      column = next.id;
    } else return;
    e.preventDefault();
    const last = this.#others(item.id, column).length;
    index = Math.min(index, last);
    this._held = { ...held, column, index };
    this._say = translate(this, '{column}, position {n} of {total}.', { column: this.#title(column), n: index + 1, total: last + 1 });
  };
  /** Put the card that is held down where it stands. */
  #dropHeld() {
    const held = this._held;
    const label = held && this.#where(held.id)?.item.title;
    this._held = null;
    if (!held || label == null) return;
    this._say = this.#commit(held.id, held.column, held.index)
      ? translate(this, '{label} dropped in {column}, position {n}.', { label, column: this.#title(held.column), n: held.index + 1 })
      : translate(this, '{label} stays where it was.', { label });
  }
  /** Focus left a card that was picked up with the keyboard: drop it where it is. */
  #focusOut = () => { setTimeout(() => { if (this._held?.tap === false && this.#focused() !== this._held.id) this.#dropHeld(); }); };
  #click = (e: Event, item: KanbanItem) => { if (!this._held && !controlOf(e, e.currentTarget)) this.emit('pm-select', { id: item.id, item }); };

  #card(item: KanbanItem) {
    const tags = (item.tags ?? []).map((t): { label: string; tone?: Tone | undefined } => (typeof t === 'string' ? { label: t, tone: 'neutral' } : t));
    const held = this._held?.id === item.id;
    return html`<li class="pm-kanban-card" part="card" data-id=${item.id} data-tone=${item.tone ?? nothing} tabindex="0"
      aria-roledescription=${this.disabled ? nothing : translate(this, 'movable card')} aria-describedby=${this.disabled ? nothing : 'help'}
      ?data-static=${this.disabled} ?data-grabbed=${held} ?data-source=${this._drop?.id === item.id}
      @pointerdown=${(e: On<HTMLElement, PointerEvent>) => this.#down(e, item)} @keydown=${(e: KeyboardEvent) => this.#key(e, item)} @click=${(e: Event) => this.#click(e, item)}>
      <span class="pm-kanban-title">${item.title}</span>
      ${this.disabled ? nothing : html`<button type="button" class="pm-kanban-add pm-kanban-move" tabindex="-1" aria-pressed=${held}
        aria-label=${translate(this, 'Move {label}', { label: item.title })} @click=${(e: On<Element>) => this.#pick(e, item)}>${lineIcon(GRIP)}</button>`}
      ${item.text ? html`<p class="pm-kanban-text">${item.text}</p>` : nothing}
      ${tags.length ? html`<span class="pm-kanban-tags">${tags.map((t) => html`<span class="pm-badge" data-tone=${t.tone ?? 'neutral'}>${t.label}</span>`)}</span>` : nothing}
      ${item.meta || item.assignee ? html`<div class="pm-kanban-foot">
        <span class="pm-kanban-meta">${item.meta ?? ''}</span>
        ${item.assignee ? html`<span class="pm-kanban-avatar" role="img" aria-label=${item.assignee} title=${item.assignee}>${initials(item.assignee)}</span>` : nothing}
      </div>` : nothing}
    </li>`;
  }

  override render() {
    const drop = this._drop, items = this.#drawn;
    return html`<div class="pm-kanban" part="base" role="group" aria-label=${this.label ?? translate(this, 'Board')} @focusout=${this.#focusOut} @touchmove=${this.#drag.touchmove}>
      ${this.columns.map((col) => {
        const cards = this.#of(col.id, items);
        // While a card is dragged, a gap of its size shows where it will land.
        const rows: (KanbanItem | 'drop')[] = [...cards];
        if (drop?.column === col.id) {
          const others = cards.filter((c) => c.id !== drop.id);
          const before = others[drop.index];
          rows.splice(before ? rows.indexOf(before) : rows.length, 0, 'drop');
        }
        const shown = cards.filter((c) => c.id !== drop?.id).length + (drop?.column === col.id ? 1 : 0);
        return html`<section class="pm-kanban-column" part="column" data-column=${col.id} data-tone=${col.tone ?? 'neutral'} aria-labelledby=${`h-${col.id}`} ?data-target=${drop?.column === col.id} @click=${(e: Event) => this.#place(e, col.id)}>
          <header class="pm-kanban-head">
            <span class="pm-kanban-dot" aria-hidden="true"></span>
            <div class="pm-kanban-heading" role="heading" aria-level=${Math.min(6, Math.max(1, Number(this.headingLevel) || 3))} id=${`h-${col.id}`}>${col.title}</div>
            <span class="pm-kanban-count" ?data-over=${col.limit !== undefined && shown > col.limit}
              aria-label=${col.limit !== undefined ? translate(this, '{n} of at most {max} cards', { n: shown, max: col.limit }) : translate(this, '{n} cards', { n: shown })}>${shown}${col.limit !== undefined ? ` / ${col.limit}` : ''}</span>
            ${this.addable ? html`<button type="button" class="pm-kanban-add" aria-label=${translate(this, 'Add a card to {label}', { label: col.title })} @click=${() => this.emit('pm-add', { column: col.id })}>${lineIcon(PLUS)}</button>` : nothing}
          </header>
          <ul class="pm-kanban-list" role="list">
            ${repeat(rows, (r) => (r === 'drop' ? '\u0000drop' : r.id), (r) => (r === 'drop'
              ? html`<li class="pm-kanban-drop" aria-hidden="true" style=${`block-size:${drop?.size}px`}></li>`
              : this.#card(r)))}
            ${rows.length === 0 ? html`<li class="pm-kanban-empty">${this.emptyText ?? translate(this, 'Nothing here')}</li>` : nothing}
          </ul>
        </section>`;
      })}
      <span class="sr" id="help">${translate(this, 'Press Space to move this card, Enter to open it.')}</span>
      <span class="sr" aria-live="assertive">${this._say}</span>
    </div>`;
  }
}

defineElement('pm-kanban', PmKanban);

declare global {
  interface HTMLElementTagNameMap {
    'pm-kanban': PmKanban;
  }
}
