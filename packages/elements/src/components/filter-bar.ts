import { composing } from '../composing';
import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { showFilled, slotHidden } from '../slot';
import buttonCss from '../styles/button';
import filterBarCss from '../styles/filter-bar';
import inputCss from '../styles/input';

export interface PmFilterBarEvents {
  'pm-search': { value: string };
  'pm-clear': void;
}

/**
 * Filter bar: a search field, your filters and view switches in one row above a list or table.
 *
 * It is the `.pm-filter-bar` block as an element, with what the block leaves to you: its own search field, which
 * fires `pm-search` a moment after typing stops (at once on Enter), and a "Clear all" button that shows while the
 * search has text or `active` says filters are applied. Clear all empties the search and fires `pm-clear`: reset
 * your filters there and set `active` back to 0 (cancel the event to keep the search). Put filters (selects, a
 * segmented control, chips) in it and view switches or actions in the `end` slot. The row wraps on narrow screens,
 * with the search on a row of its own on a phone.
 * @tag pm-filter-bar
 * @slot - Filters: selects, a segmented control, toggle chips.
 * @slot end - View switches and actions, kept at the end of the row.
 * @csspart base - The row.
 * @csspart search - The search field.
 * @csspart clear - The "Clear all" button.
 * @fires pm-search - The search text changed (after `debounce` ms, or at once on Enter).
 * @fires pm-clear - Clear all was pressed: reset your filters. Cancel it to keep the search text.
 * @example <pm-filter-bar label="Search orders" active="1"><pm-select label="Status" hide-label placeholder="Any status"><option>Paid</option><option>Refunded</option></pm-select></pm-filter-bar>
 */
export class PmFilterBar extends PmElement<PmFilterBarEvents> {
  static override componentName = 'filter-bar';
  static override styles = [...PmElement.styles, toneCss, inputCss, buttonCss, filterBarCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    value: {}, placeholder: {}, label: {}, active: { type: Number }, debounce: { type: Number },
    clearLabel: { attribute: 'clear-label' }, disabled: { type: Boolean, reflect: true },
  };
  /** The search text. */
  declare value: string;
  /** Text in the empty search field (default: the label). */
  declare placeholder?: string | undefined;
  /** Accessible name of the bar and its search field (default "Search"). */
  declare label?: string | undefined;
  /** How many filters are applied: above 0, "Clear all" shows even with an empty search. */
  declare active: number;
  /** Milliseconds after the last key press before `pm-search` fires (default 250). */
  declare debounce: number;
  /** Text of the clear button (default "Clear all"). */
  declare clearLabel?: string | undefined;
  /** The search field and the clear button cannot be used. */
  declare disabled: boolean;

  #timer = 0;

  constructor() { super(); this.value = ''; this.active = 0; this.debounce = 250; this.disabled = false; }

  override disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this.#timer); }

  /** Empty the search and fire `pm-clear` (what the "Clear all" button does). */
  clear() {
    if (!this.emit('pm-clear')) return;
    clearTimeout(this.#timer);
    // The button goes away with what it cleared: focus moves to the search field, not to the page.
    const onButton = (this.renderRoot as ShadowRoot).activeElement?.classList.contains('pm-filter-clear');
    if (this.value) { this.value = ''; this.emit('pm-search', { value: '' }, { cancelable: false }); }
    if (onButton) void this.updateComplete.then(() => this.#field()?.focus());
  }

  #field() { return this.renderRoot.querySelector<HTMLInputElement>('input'); }

  #onInput(e: Event) {
    this.value = (e.target as HTMLInputElement).value;
    clearTimeout(this.#timer);
    this.#timer = window.setTimeout(() => this.emit('pm-search', { value: this.value }, { cancelable: false }), Math.max(0, this.debounce || 0));
  }
  #onKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || composing(e)) return;
    e.preventDefault();
    clearTimeout(this.#timer);
    this.emit('pm-search', { value: this.value }, { cancelable: false });
  }

  override render() {
    const label = this.label || translate(this, 'Search');
    const filtered = !!this.value || this.active > 0;
    return html`<div class="pm-filter-bar" part="base" role="search" aria-label=${label}>
      <span class="pm-filter-field">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="11" cy="11" r="7"></circle><path d="m20 20-3.5-3.5"></path></svg>
        <input class="pm-input" part="search" type="search" aria-label=${label} placeholder=${this.placeholder ?? label} .value=${this.value}
          ?disabled=${this.disabled} autocomplete="off" enterkeyhint="search" @input=${this.#onInput} @keydown=${this.#onKey} />
      </span>
      <slot></slot>
      ${filtered ? html`<button type="button" class="pm-button pm-filter-clear" part="clear" data-variant="ghost" data-tone="neutral"
        ?disabled=${this.disabled} @click=${() => this.clear()}>${this.clearLabel || translate(this, 'Clear all')}</button>` : nothing}
      <div class="pm-filter-end" .hidden=${slotHidden(this, 'end')}><slot name="end" @slotchange=${showFilled}></slot></div>
    </div>`;
  }
}

defineElement('pm-filter-bar', PmFilterBar);

declare global {
  interface HTMLElementTagNameMap {
    'pm-filter-bar': PmFilterBar;
  }
}
