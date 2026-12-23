import { defaultMessage } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type TemplateResult } from 'lit';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { PmElement, defineElement } from '../base';
import extrasCss from '../styles/extras';

export interface PmVirtualListEvents {
  'pm-end': { count: number };
  'pm-select': { item: unknown; index: number };
}

/** The height it is drawn for until its own is known, and where that is lower: to take rows away would only be another draw. */
const VIEW = 320;

/**
 * List for thousands of rows: only the rows in view exist in the page, so scrolling stays fast.
 *
 * Give it `items` and, for anything richer than text, a `renderItem` function. Every row has the same height
 * (`item-height`). Rows carry their position ("row 120 of 5,000") for screen readers, and `pm-end` fires near the
 * end so more rows can be loaded.
 * @tag pm-virtual-list
 * @fires pm-end - The end of the list is in view (load more here). `detail.count` is how many items there are.
 * @fires pm-select - A row was activated by click or Enter.
 * @example <pm-virtual-list label="Log lines" item-height="36"></pm-virtual-list>
 */
export class PmVirtualList extends PmElement<PmVirtualListEvents> {
  static override componentName = 'virtual-list';
  static override styles = [...PmElement.styles, extrasCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    items: { type: Array }, itemHeight: { type: Number, attribute: 'item-height' }, height: {}, label: {}, overscan: { type: Number },
    emptyText: { attribute: 'empty-text' }, renderItem: { attribute: false }, _top: { state: true }, _view: { state: true },
  };
  /** The rows: strings, numbers or objects (objects need `renderItem`, or have a `label`). */
  declare items: unknown[];
  /** Height of every row in pixels (default 40). */
  declare itemHeight: number;
  /** Height of the list: any CSS length (default 20rem). */
  declare height?: string | undefined;
  /** Accessible name of the list. */
  declare label?: string | undefined;
  /** Extra rows kept above and below the visible ones (default 4). */
  declare overscan: number;
  /** Shown when there are no items. */
  declare emptyText: string;
  /** Returns a row's content: a string of trusted HTML or a Lit template. Property only. */
  declare renderItem?: ((item: unknown, index: number) => string | TemplateResult) | undefined;
  declare _top: number;
  declare _view: number;
  #resize?: ResizeObserver | undefined;
  #endAt = -1;

  constructor() { super(); this.items = []; this.itemHeight = 40; this.overscan = 4; this.emptyText = 'Nothing here'; this._top = 0; this._view = VIEW; }

  override connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) this.#resize?.observe(this.renderRoot.querySelector('.pm-vlist')!);
  }

  override firstUpdated() {
    const box = this.renderRoot.querySelector<HTMLElement>('.pm-vlist')!;
    if (typeof ResizeObserver === 'undefined') return;
    this.#resize = new ResizeObserver(() => { this._view = Math.max(VIEW, box.clientHeight); });
    this.#resize.observe(box);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#resize?.disconnect(); }

  /** Scroll a row into view. */
  scrollToIndex(index: number, behavior: ScrollBehavior = 'auto') {
    this.renderRoot.querySelector('.pm-vlist')?.scrollTo({ top: Math.max(0, Math.min(index, this.items.length - 1)) * this.itemHeight, behavior });
  }

  #onScroll = (e: Event) => {
    const box = e.currentTarget as HTMLElement;
    this._top = box.scrollTop;
    const n = this.items.length;
    if (n && box.scrollTop + box.clientHeight >= n * this.itemHeight - this.itemHeight * 2 && this.#endAt !== n) {
      this.#endAt = n;
      this.emit('pm-end', { count: n });
    }
  };
  #onKey = (e: KeyboardEvent) => {
    const box = e.currentTarget as HTMLElement;
    if (e.defaultPrevented || e.isComposing || !(e.target instanceof HTMLElement)) return;
    const row = e.target.dataset['index'];
    if ((e.target !== box && !row) || !this.items.length) return;
    const index = row === undefined ? Math.floor(box.scrollTop / this.itemHeight) : Number(row);
    if (e.key === 'Enter') {
      e.preventDefault();
      if (index < this.items.length) this.emit('pm-select', { item: this.items[index], index });
      return;
    }
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = row === undefined ? 0 : e.key === 'ArrowDown' ? 1 : -1;
      const next = Math.min(this.items.length - 1, Math.max(0, index + step));
      const top = next * this.itemHeight;
      box.scrollTop = Math.min(top, Math.max(box.scrollTop, top + this.itemHeight - box.clientHeight));
      this._top = box.scrollTop;
      void this.updateComplete.then(() => box.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus({ preventScroll: true }));
      return;
    }
    const page = Math.max(1, Math.floor(box.clientHeight / this.itemHeight) - 1) * this.itemHeight;
    const to = e.key === 'Home' ? 0 : e.key === 'End' ? box.scrollHeight : e.key === 'PageDown' ? box.scrollTop + page : e.key === 'PageUp' ? box.scrollTop - page : null;
    if (to !== null) { e.preventDefault(); box.focus({ preventScroll: true }); box.scrollTo({ top: to }); }
  };
  #text(item: unknown): string {
    return item !== null && typeof item === 'object' ? String((item as { label?: unknown }).label ?? '') : String(item ?? '');
  }

  override render() {
    const n = this.items.length;
    const h = Math.max(1, this.itemHeight);
    const first = Math.max(0, Math.floor(this._top / h) - this.overscan);
    const last = Math.min(n, Math.ceil((this._top + this._view) / h) + this.overscan);
    const rows: TemplateResult[] = [];
    for (let i = first; i < last; i++) {
      const item = this.items[i];
      const out = this.renderItem ? this.renderItem(item, i) : this.#text(item);
      rows.push(html`<div class="pm-vlist-row" part="row" role="listitem" tabindex="-1" aria-setsize=${n} aria-posinset=${i + 1} data-index=${i}
        style="inset-block-start: ${i * h}px; block-size: ${h}px"
        @click=${() => this.emit('pm-select', { item, index: i })}>${typeof out === 'string' ? (this.renderItem ? unsafeHTML(out) : out) : out}</div>`);
    }
    return html`<div class="pm-vlist" part="base" role=${n ? 'list' : 'status'} tabindex=${n ? '0' : nothing} aria-label=${this.label ?? nothing} style=${this.height ? `--_height: ${this.height}` : nothing}
      @scroll=${this.#onScroll} @keydown=${this.#onKey}>
      ${n ? html`<div class="pm-vlist-space" style="block-size: ${n * h}px">${rows}</div>` : html`<div class="pm-vlist-empty">${defaultMessage(this, 'empty-text', this.emptyText, 'Nothing here')}</div>`}
    </div>`;
  }
}

defineElement('pm-virtual-list', PmVirtualList);

declare global {
  interface HTMLElementTagNameMap {
    'pm-virtual-list': PmVirtualList;
  }
}
