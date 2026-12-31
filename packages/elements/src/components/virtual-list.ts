import type { On } from '../listener';
import { endless } from '../attribute-properties';
import { defaultMessage } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues, type TemplateResult } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { unsafeHTML } from 'lit/directives/unsafe-html.js';
import { PmElement, defineElement } from '../base';
import { controlOf } from '../control-of';
import { beforePaint } from '../look';
import { EndOfList } from '../scrolling';
import extrasCss from '../styles/extras';
import { cssValue } from '../css-value';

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
 *
 * The arrow keys, Page Up and Page Down, Home and End move from row to row, and Enter activates the row that has the
 * focus. That row stays in the page while the list is scrolled elsewhere. A button or a link in a row keeps its own
 * clicks and keys.
 * @tag pm-virtual-list
 * @fires pm-end - The end of the list is in view: load more. Once for the items that are there, also when they do not fill the list, and again when the reader comes back to the end. `detail.count` is how many items there are.
 * @fires pm-select - A row was activated by click or Enter.
 * @csspart row - One row.
 * @example <pm-virtual-list label="Log lines" item-height="36"></pm-virtual-list>
 */
export class PmVirtualList extends PmElement<PmVirtualListEvents> {
  static override componentName = 'virtual-list';
  static override styles = [...PmElement.styles, extrasCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    items: { type: Array }, itemHeight: { type: Number, attribute: 'item-height' }, height: {}, label: {}, overscan: { type: Number, converter: endless },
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
  #end = new EndOfList();
  /** The row that had the focus as the list was drawn. */
  #at = NaN;

  constructor() { super(); this.items = []; this.itemHeight = 40; this.overscan = 4; this.emptyText = 'Nothing here'; this._top = 0; this._view = VIEW; }

  override connectedCallback() {
    super.connectedCallback();
    const box = this.hasUpdated ? this.renderRoot.querySelector('.pm-vlist') : null;
    if (!box) return;
    this.#resize?.observe(box);
    // Moved in the page, a box is at its top again, and says nothing of it: back to the rows that are drawn.
    beforePaint(this, () => () => { box.scrollTop = this._top; });
  }

  override firstUpdated() {
    const box = this.renderRoot.querySelector<HTMLElement>('.pm-vlist');
    if (!box || typeof ResizeObserver === 'undefined') return;
    this.#resize = new ResizeObserver(() => { this._view = Math.max(VIEW, box.clientHeight); });
    this.#resize.observe(box);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#resize?.disconnect(); }

  /** Scroll a row into view. */
  scrollToIndex(index: number, behavior: ScrollBehavior = 'auto') {
    this.renderRoot.querySelector('.pm-vlist')?.scrollTo({ top: Math.max(0, Math.min(index, this.items.length - 1)) * this.itemHeight, behavior });
  }

  #onScroll = (e: On<HTMLElement>) => {
    const box = e.currentTarget;
    this._top = box.scrollTop;
    this.#tell(this.#atEnd(box));
  };
  /** What an item holds says which one it is: an app makes its objects anew. */
  #key = (index: number) => { try { return String(JSON.stringify(this.items[index])); } catch { return ''; } };
  /** How many items the list has, while their end is in view. */
  #atEnd(box: HTMLElement) {
    const n = this.items.length;
    return box.clientHeight && box.scrollTop + box.clientHeight >= (n - 2) * this.itemHeight ? n : 0;
  }
  #tell(count: number) { if (this.#end.reached(count, this.#key)) this.emit('pm-end', { count }); }
  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (this.#at >= 0 && !this.shadowRoot?.activeElement) this.renderRoot.querySelector<HTMLElement>(`[data-index="${this.#at}"]`)?.focus({ preventScroll: true });
    // Items that do not fill the box cannot be scrolled: their end is in view as they are drawn.
    if (changed.size !== 1 || !changed.has('_top')) beforePaint(this, this.#look);
  }
  #look = () => {
    const box = this.renderRoot.querySelector<HTMLElement>('.pm-vlist');
    const count = box ? this.#atEnd(box) : 0;
    return () => this.#tell(count);
  };
  #onKey = (e: On<HTMLElement, KeyboardEvent>) => {
    const box = e.currentTarget;
    if (e.defaultPrevented || e.isComposing || !(e.target instanceof HTMLElement)) return;
    const row = e.target.dataset['index'];
    const last = this.items.length - 1;
    if ((e.target !== box && !row) || last < 0) return;
    // From the box itself the first key goes to the first row in view.
    const index = row === undefined ? Math.floor(box.scrollTop / this.itemHeight) : Number(row);
    const step = row === undefined ? 0 : 1;
    const page = Math.max(1, Math.floor(box.clientHeight / this.itemHeight) - 1);
    if (e.key === 'Enter' && index <= last) this.emit('pm-select', { item: this.items[index], index });
    const to = e.key === 'ArrowDown' ? index + step : e.key === 'ArrowUp' ? index - step : e.key === 'PageDown' ? index + page : e.key === 'PageUp' ? index - page
      : e.key === 'Home' ? 0 : e.key === 'End' ? last : undefined;
    if (to === undefined && e.key !== 'Enter') return;
    e.preventDefault();
    if (to === undefined) return;
    const next = Math.min(last, Math.max(0, to));
    const top = next * this.itemHeight;
    box.scrollTop = Math.min(top, Math.max(box.scrollTop, top + this.itemHeight - box.clientHeight));
    this._top = box.scrollTop;
    void this.updateComplete.then(() => box.querySelector<HTMLElement>(`[data-index="${next}"]`)?.focus({ preventScroll: true }));
  };
  #text(item: unknown): string {
    return String((item !== null && typeof item === 'object' ? 'label' in item && item.label : item) ?? '');
  }

  override render() {
    const n = this.items.length;
    const h = Math.max(1, this.itemHeight);
    const first = Math.max(0, Math.floor(this._top / h) - this.overscan);
    const last = Math.min(n, Math.ceil((this._top + this._view) / h) + this.overscan);
    const shown = Array.from({ length: Math.max(0, last - first) }, (_, i) => first + i);
    // The row with the focus stays, wherever the list is scrolled to: Enter in it, or on a button of it, is meant for it.
    // When its item is taken out, the last one that is left has its place.
    const at = this.#at = Math.min(Number(this.shadowRoot?.activeElement?.closest<HTMLElement>('[data-index]')?.dataset['index']), n - 1);
    if (at < first && n) shown.unshift(at);
    else if (at >= last) shown.push(at);
    const rows = repeat(shown, (i) => i, (i) => {
      const item = this.items[i];
      const out = this.renderItem ? this.renderItem(item, i) : this.#text(item);
      return html`<div class="pm-vlist-row" part="row" role="listitem" tabindex="-1" aria-setsize=${n} aria-posinset=${i + 1} data-index=${i}
        style="inset-block-start: ${i * h}px; block-size: ${h}px"
        @click=${(e: Event) => { if (!controlOf(e, e.currentTarget)) this.emit('pm-select', { item, index: i }); }}>${typeof out === 'string' ? (this.renderItem ? unsafeHTML(out) : out) : out}</div>`;
    });
    return html`<div class="pm-vlist" part="base" role=${n ? 'list' : 'status'} tabindex=${n ? '0' : nothing} aria-label=${this.label ?? nothing} style=${this.height ? `--_height: ${cssValue(this.height)}` : nothing}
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
