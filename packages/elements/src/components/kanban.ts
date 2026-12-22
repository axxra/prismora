import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { flip } from '../motion/index';
import { repeat } from 'lit/directives/repeat.js';
import { PmElement, defineElement, type Tone } from '../base';
import badgeCss from '../styles/badge';
import kanbanCss from '../styles/kanban';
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

const list = <T>(fallback: T[]) => ({ fromAttribute: (v: string | null): T[] => { try { return v ? JSON.parse(v) as T[] : fallback; } catch { return fallback; } } });

export interface PmKanbanEvents {
  'pm-move': KanbanMove;
  'pm-select': { id: string; item: KanbanItem };
  'pm-add': { column: string };
}

/**
 * Kanban board: columns of cards that people move between stages, for a sales pipeline, tasks or hiring.
 *
 * Give it `columns` and `items`; it draws the cards, so it works the same in every framework. Drag a card with the
 * mouse, or press and hold it on a touch screen. With the keyboard: Space picks a card up, the arrow keys move it
 * within and between columns, Space drops it and Escape puts it back; every step is announced. Enter or a click
 * opens a card (`pm-select`). A move fires `pm-move` first: call `preventDefault()` to refuse it (then nothing
 * changes), otherwise the board reorders itself and `detail.items` is the new list to save.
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
    columns: { converter: list<KanbanColumn>([]) }, items: { converter: list<KanbanItem>([]) }, label: {},
    addable: { type: Boolean }, disabled: { type: Boolean, reflect: true }, emptyText: { attribute: 'empty-text' }, headingLevel: { type: Number, attribute: 'heading-level' },
    _drop: { state: true }, _grabbed: { state: true }, _say: { state: true },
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
  /** Text of a column without cards (default "No cards"). */
  declare emptyText?: string | undefined;
  /** Heading level of the column titles, 1 to 6 (default 3). */
  declare headingLevel?: number | undefined;
  declare _drop: { id: string; column: string; index: number; size: number } | null;
  declare _grabbed: string | null;
  declare _say: string;

  #press?: { id: string; x: number; y: number; dx: number; dy: number; el: HTMLElement; timer?: ReturnType<typeof setTimeout>; touch: boolean } | undefined;
  #ghost?: HTMLElement | undefined;
  #before?: KanbanItem[] | undefined;
  #preview?: KanbanItem[] | undefined;
  #skipClick = false;

  constructor() {
    super();
    this.columns = []; this.items = []; this.addable = false; this.disabled = false;
    this._drop = null; this._grabbed = null; this._say = '';
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#end();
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

  /** Ask, then apply. `from` is where the card was before the gesture began. */
  #commit(id: string, column: string, index: number, before: KanbanItem[]): boolean {
    const from = this.#where(id, before);
    if (!from || !this.columns.some(c => c.id === column)) return false;
    const items = this.#placed(id, column, index, before);
    const to = this.#where(id, items)!;
    if (from.column === to.column && from.index === to.index) { this.items = before; return false; }
    const detail: KanbanMove = { id, item: to.item, from: { column: from.column, index: from.index }, to: { column: to.column, index: to.index }, items };
    const current = this.items;
    if (!this.emit('pm-move', detail)) { if (this.items === current) this.items = before; return false; }
    if (this.items !== current) return true;
    // The other cards glide to their new places (none where motion is reduced).
    void flip(this.renderRoot.querySelectorAll('.pm-kanban-card'), () => { this.items = items; return this.updateComplete.then(() => undefined); });
    return true;
  }

  /** Move a card from your own code; fires `pm-move` like a drag. Returns false when a listener refused it. */
  move(id: string, column: string, index = Number.MAX_SAFE_INTEGER): boolean { return this.#commit(id, column, index, this.items); }

  // ---- Pointer ----
  #down = (e: PointerEvent, item: KanbanItem) => {
    if (this.disabled || e.button !== 0 || this._grabbed) return;
    const el = e.currentTarget as HTMLElement;
    const r = el.getBoundingClientRect();
    const touch = e.pointerType === 'touch';
    this.#press = { id: item.id, x: e.clientX, y: e.clientY, dx: e.clientX - r.left, dy: e.clientY - r.top, el, touch };
    // A finger scrolls the board; holding still for a moment picks the card up instead.
    if (touch) this.#press.timer = setTimeout(() => this.#lift(this.#press!.x, this.#press!.y), 280);
    window.addEventListener('pointermove', this.#moveTo);
    window.addEventListener('pointerup', this.#up);
    window.addEventListener('pointercancel', this.#cancel);
    this.addEventListener('touchmove', this.#noScroll, { passive: false });
  };
  #noScroll = (e: TouchEvent) => { if (this._drop) e.preventDefault(); };

  #lift(x: number, y: number) {
    const p = this.#press;
    if (!p || this._drop || !this.#where(p.id)) return;
    const r = p.el.getBoundingClientRect();
    const ghost = document.createElement('div');
    ghost.className = 'pm-kanban-ghost';
    ghost.setAttribute('aria-hidden', 'true');
    ghost.append(p.el.cloneNode(true));
    ghost.style.inlineSize = `${r.width}px`;
    this.renderRoot.append(ghost);
    try { ghost.popover = 'manual'; ghost.showPopover(); } catch { /* no top layer: it stays a fixed box */ }
    this.#ghost = ghost;
    const at = this.#where(p.id)!;
    this._drop = { id: p.id, column: at.column, index: at.index, size: r.height };
    this.#follow(x, y);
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
    const column = best.dataset['column']!;
    if (column !== this._drop.column || index !== this._drop.index) this._drop = { ...this._drop, column, index };
    // Near a side edge the board scrolls.
    const board = this.renderRoot.querySelector<HTMLElement>('.pm-kanban');
    if (board) {
      const r = board.getBoundingClientRect();
      if (x < r.left + 48) board.scrollLeft -= 14; else if (x > r.right - 48) board.scrollLeft += 14;
    }
  }

  #moveTo = (e: PointerEvent) => {
    const p = this.#press;
    if (!p) return;
    const far = Math.hypot(e.clientX - p.x, e.clientY - p.y);
    if (!this._drop) {
      if (p.touch) { if (far > 10) this.#end(); return; }   // the finger moved first: it is a scroll
      if (far < 5) return;
      this.#lift(e.clientX, e.clientY);
    }
    this.#follow(e.clientX, e.clientY);
  };
  #up = () => {
    const drop = this._drop;
    this.#end();
    if (drop) {
      this.#skipClick = true;
      setTimeout(() => { this.#skipClick = false; }, 0);
      if (this.#commit(drop.id, drop.column, drop.index, this.items)) this._say = translate(this, '{label} moved to {column}.', { label: this.#where(drop.id)?.item.title ?? translate(this, 'Card'), column: this.#title(drop.column) });
    }
  };
  #cancel = () => this.#end();
  #end() {
    clearTimeout(this.#press?.timer);
    this.#press = undefined;
    this.#ghost?.remove();
    this.#ghost = undefined;
    this.#before = undefined;
    this._drop = null;
    window.removeEventListener('pointermove', this.#moveTo);
    window.removeEventListener('pointerup', this.#up);
    window.removeEventListener('pointercancel', this.#cancel);
    this.removeEventListener('touchmove', this.#noScroll);
  }

  // ---- Keyboard ----
  #refocus(id: string) {
    void this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`.pm-kanban-card[data-id="${CSS.escape(id)}"]`)?.focus());
  }
  #key = (e: KeyboardEvent, item: KanbanItem) => {
    if (e.target !== e.currentTarget) return;
    const grabbed = this._grabbed === item.id;
    if (e.key === 'Enter' && !grabbed) { this.emit('pm-select', { id: item.id, item }); return; }
    if (this.disabled) return;
    if (e.key === ' ') {
      e.preventDefault();
      if (grabbed) { this.#dropKey(); return; }
      this.#before = this.items; this.#preview = undefined; this._grabbed = item.id;
      const at = this.#where(item.id)!;
      this._say = translate(this, 'Picked up {label}. {column}, position {n} of {total}. Arrow keys move it, Space drops it, Escape cancels.', { label: item.title, column: this.#title(at.column), n: at.index + 1, total: this.#of(at.column).length });
      return;
    }
    if (!grabbed) return;
    if (e.key === 'Escape') {
      e.preventDefault(); e.stopPropagation();
      if (this.items === this.#preview && this.#before) this.items = this.#before;
      this.#before = undefined; this.#preview = undefined; this._grabbed = null;
      this._say = translate(this, '{label} put back.', { label: item.title });
      this.#refocus(item.id);
      return;
    }
    const at = this.#where(item.id)!;
    const col = this.columns.findIndex((c) => c.id === at.column);
    const rtl = getComputedStyle(this).direction === 'rtl';
    let column = at.column; let index = at.index;
    if (e.key === 'ArrowUp') index = Math.max(0, at.index - 1);
    else if (e.key === 'ArrowDown') index = at.index + 1;
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      const next = this.columns[col + ((e.key === 'ArrowRight') !== rtl ? 1 : -1)];
      if (!next) return;
      column = next.id; index = Math.min(at.index, this.#of(next.id).length);
    } else return;
    e.preventDefault();
    if (this.items !== this.#preview) this.#before = this.items;
    this.items = this.#preview = this.#placed(item.id, column, index);
    const now = this.#where(item.id)!;
    this._say = translate(this, '{column}, position {n} of {total}.', { column: this.#title(now.column), n: now.index + 1, total: this.#of(now.column).length });
    this.#refocus(item.id);
  };
  #dropKey() {
    const id = this._grabbed;
    if (!id) return;
    const preview = this.#preview;
    const before = this.items === preview ? this.#before : this.items;
    this._grabbed = null; this.#before = undefined; this.#preview = undefined;
    const at = this.#where(id, preview);
    if (!before || !at || !this.#where(id, before)) return;
    const next = this.#of(at.column, preview)[at.index + 1];
    const index = next ? this.#of(at.column, before).filter(item => item.id !== id).findIndex(item => item.id === next.id) : -1;
    const moved = this.#commit(id, at.column, index < 0 ? at.index : index, before);
    this._say = moved ? translate(this, '{label} dropped in {column}, position {n}.', { label: at.item.title, column: this.#title(at.column), n: at.index + 1 }) : translate(this, '{label} stays where it was.', { label: at.item.title });
    this.#refocus(id);
  }
  /** Focus left a card that was picked up: drop it where it is. */
  #focusOut = () => {
    setTimeout(() => {
      const active = (this.renderRoot as ShadowRoot).activeElement as HTMLElement | null;
      if (this._grabbed && active?.dataset['id'] !== this._grabbed) this.#dropKey();
    }, 0);
  };
  #click = (item: KanbanItem) => { if (!this.#skipClick && !this._grabbed) this.emit('pm-select', { id: item.id, item }); };

  #card(item: KanbanItem) {
    const tags = (item.tags ?? []).map((t) => (typeof t === 'string' ? { label: t, tone: 'neutral' as Tone } : t));
    return html`<li class="pm-kanban-card" part="card" data-id=${item.id} data-tone=${item.tone ?? nothing} tabindex="0"
      aria-roledescription=${this.disabled ? nothing : translate(this, 'movable card')} aria-describedby=${this.disabled ? nothing : 'help'}
      ?data-static=${this.disabled} ?data-grabbed=${this._grabbed === item.id} ?data-source=${this._drop?.id === item.id}
      @pointerdown=${(e: PointerEvent) => this.#down(e, item)} @keydown=${(e: KeyboardEvent) => this.#key(e, item)} @click=${() => this.#click(item)}>
      <span class="pm-kanban-title">${item.title}</span>
      ${item.text ? html`<p class="pm-kanban-text">${item.text}</p>` : nothing}
      ${tags.length ? html`<span class="pm-kanban-tags">${tags.map((t) => html`<span class="pm-badge" data-tone=${t.tone ?? 'neutral'}>${t.label}</span>`)}</span>` : nothing}
      ${item.meta || item.assignee ? html`<div class="pm-kanban-foot">
        <span class="pm-kanban-meta">${item.meta ?? ''}</span>
        ${item.assignee ? html`<span class="pm-kanban-avatar" role="img" aria-label=${item.assignee} title=${item.assignee}>${initials(item.assignee)}</span>` : nothing}
      </div>` : nothing}
    </li>`;
  }

  override render() {
    const drop = this._drop;
    return html`<div class="pm-kanban" part="base" role="group" aria-label=${this.label ?? translate(this, 'Board')} @focusout=${this.#focusOut}>
      ${this.columns.map((col) => {
        const cards = this.#of(col.id);
        // While a card is dragged, a gap of its size shows where it will land.
        const rows: (KanbanItem | 'drop')[] = [...cards];
        if (drop?.column === col.id) {
          const others = cards.filter((c) => c.id !== drop.id);
          const before = others[drop.index];
          rows.splice(before ? rows.indexOf(before) : rows.length, 0, 'drop');
        }
        const shown = cards.filter((c) => c.id !== drop?.id).length + (drop?.column === col.id ? 1 : 0);
        return html`<section class="pm-kanban-column" part="column" data-column=${col.id} data-tone=${col.tone ?? 'neutral'} aria-labelledby=${`h-${col.id}`} ?data-target=${drop?.column === col.id}>
          <header class="pm-kanban-head">
            <span class="pm-kanban-dot" aria-hidden="true"></span>
            <div class="pm-kanban-heading" role="heading" aria-level=${Math.min(6, Math.max(1, Number(this.headingLevel) || 3))} id=${`h-${col.id}`}>${col.title}</div>
            <span class="pm-kanban-count" ?data-over=${col.limit !== undefined && shown > col.limit}
              aria-label=${col.limit !== undefined ? translate(this, '{n} of at most {max} cards', { n: shown, max: col.limit }) : translate(this, '{n} cards', { n: shown })}>${shown}${col.limit !== undefined ? ` / ${col.limit}` : ''}</span>
            ${this.addable ? html`<button type="button" class="pm-kanban-add" aria-label=${translate(this, 'Add a card to {label}', { label: col.title })} @click=${() => this.emit('pm-add', { column: col.id })}>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M12 5v14M5 12h14" /></svg></button>` : nothing}
          </header>
          <ul class="pm-kanban-list" role="list">
            ${repeat(rows, (r) => (r === 'drop' ? '\u0000drop' : r.id), (r) => (r === 'drop'
              ? html`<li class="pm-kanban-drop" aria-hidden="true" style=${`block-size:${drop!.size}px`}></li>`
              : this.#card(r)))}
            ${rows.length === 0 ? html`<li class="pm-kanban-empty">${this.emptyText ?? translate(this, 'No cards')}</li>` : nothing}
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
