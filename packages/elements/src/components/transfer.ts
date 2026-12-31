import type { On } from '../listener';
import { defaultMessage, msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { defineElement } from '../base';
import { normalizeOptions, shownOptions, textOf } from '../choices';
import { FieldValidity } from '../field-validity';
import { shortcutKey } from '../shortcut-key';
import { PmFieldElement, toList } from './field-element';
import { transitionSheet } from '../transition-sheet';
import buttonCss from '../styles/button';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import pickersCss from '../styles/pickers';
import { lineIcon } from '../named-icon';
import { AFTER, BEFORE, CHECK } from '../shapes';
import { cssValue } from '../css-value';

const ALL_AFTER = 'M6 6l6 6-6 6M13 6l6 6-6 6';
const ALL_BEFORE = 'M18 6l-6 6 6 6M11 6l-6 6 6 6';

export interface TransferOption { value: string; label: string; disabled?: boolean | undefined }
type Side = 'source' | 'target';

export interface PmTransferEvents { 'pm-change': { value: string; values: string[] } }


/**
 * Transfer list: move items between "available" and "selected" (assign permissions, pick table columns).
 *
 * Tick items and use the arrow buttons, or double-click an item to move it. In each list: Up and Down move, Space
 * ticks, Enter moves the ticked items across, Ctrl+A ticks all. `value` is the selected values joined with commas,
 * `values` the same as a list. Form-associated: submits one entry per selected item.
 *
 * The selected values are kept while `options` change. One that no option has is not listed, submitted or counted; it
 * stays in `values`, and is listed again when an option has it.
 * @tag pm-transfer
 * @fires pm-change - The selection changed. `detail.value` is `detail.values` joined with commas.
 * @csspart pane - One of the two lists, with its head.
 * @example <pm-transfer label="Columns" name="columns" options='[{"value":"name","label":"Name"},{"value":"email","label":"Email"}]' value="name"></pm-transfer>
 */
export class PmTransfer extends PmFieldElement<PmTransferEvents> {
  static override componentName = 'transfer';
  static override styles = [...PmFieldElement.styles, toneCss, transitionSheet, fieldCss, inputCss, buttonCss, listboxCss, pickersCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = {
    options: { type: Array }, value: { converter: (text: string | null) => text }, values: { attribute: false, noAccessor: true, state: true }, name: { reflect: true }, label: {}, hint: {}, error: {},
    required: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true }, searchable: { type: Boolean },
    sourceLabel: { attribute: 'source-label' }, targetLabel: { attribute: 'target-label' }, height: {}, hideLabel: { type: Boolean, attribute: 'hide-label' },
    _ticked: { state: true }, _active: { state: true }, _query: { state: true },
  };
  /** Every item that can be chosen. Values are compared as text: `1` is the same as `"1"`. */
  declare options: TransferOption[];
  #values: string[] = [];
  /**
   * The selected values joined with commas, in the order they were added. Also accepts a list or a JSON array
   * (`value='["a","b"]'`, as before 0.2.0); use `values` for values that contain commas.
   */
  get value(): string { return this.#values.join(','); }
  set value(v: string | string[]) { this.#values = toList(v); }
  /** The selected values as a list, in the order they were added. Setting it sets `value`. */
  get values(): string[] { return [...this.#values]; }
  set values(v: string[]) { this.value = v ?? []; }
  /** Form field name: one entry per selected item is submitted under it. */
  declare name?: string | undefined;
  /** Visible label (use `hide-label` to hide it visually). */
  declare label: string;
  /** Help text under the lists. */
  declare hint?: string | undefined;
  /** Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  /** At least one item must be selected. */
  declare required: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Hide the label visually; it stays the accessible name. */
  declare hideLabel: boolean;
  /** Show a filter box above each list. */
  declare searchable: boolean;
  /** Heading of the left list (default "Available"). */
  declare sourceLabel: string;
  /** Heading of the right list (default "Selected"). */
  declare targetLabel: string;
  /** Height of the lists: any CSS length (default 14rem). */
  declare height?: string | undefined;
  declare _ticked: Record<Side, string[]>;
  declare _active: Record<Side, number>;
  declare _query: Record<Side, string>;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.#shown().length && !this.off && !this.readonly,
    missingMessage: () => translate(this, 'Please select at least one item.'), anchor: () => this.renderRoot.querySelector<HTMLElement>('.pm-listbox'),
  });
  /** The value when first connected (a move in the page is not a new default). */
  #default?: string | undefined;

  constructor() {
    super();
    this.options = []; this.label = 'Items'; this.required = false; this.disabled = false; this.searchable = false; this.hideLabel = false;
    this.sourceLabel = 'Available'; this.targetLabel = 'Selected';
    this._ticked = { source: [], target: [] }; this._active = { source: 0, target: 0 }; this._query = { source: '', target: '' };
  }
  override connectedCallback() { super.connectedCallback(); this.#default ??= this.value; }
  formResetCallback() { this.value = this.#default ?? ''; this._ticked = { source: [], target: [] }; this.resetDone(); }
  protected override restore(text: string) { this.value = text; }
  protected override syncFormValue() {
    const data = new FormData();
    const shown = this.#shown();
    if (this.name) for (const o of shown) data.append(this.name, o.value);
    this.setFormValue(this.name && shown.length ? data : null, JSON.stringify(this.#values));
  }

  get #options(): TransferOption[] { return normalizeOptions(this.options); }
  /** The selected items: the held values that an option has now (see choices.ts). What is listed, submitted and counted. */
  #shown() { return shownOptions(this.#values, this.#options); }
  /** Every item of one side, before its filter box. */
  #side(side: Side): TransferOption[] {
    if (side === 'target') return this.#shown();
    const chosen = new Set(this.#values);
    return this.#options.filter((o) => !chosen.has(o.value));
  }
  #list(side: Side): TransferOption[] {
    const all = this.#side(side);
    const q = this._query[side].trim().toLowerCase();
    return q ? all.filter((o) => o.label.toLowerCase().includes(q)) : all;
  }
  /** The ticked values of one side. A tick waits like a value does while its item is not there. */
  #ticks(side: Side): string[] {
    const ticked = this._ticked[side];
    const here = ticked.length ? new Set(this.#side(side).map((o) => o.value)) : undefined;
    return ticked.filter((v) => here?.has(v));
  }
  /** Move values to the selected list (`to = 'target'`) or back (`'source'`). */
  move(values: string[], to: Side) {
    if (this.off || this.readonly || !values.length) return;
    const cur = this.#values;
    const fixed = new Set(this.#options.filter((o) => o.disabled).map((o) => o.value));
    const movable = values.map(textOf).filter((v) => !fixed.has(v));
    const next = to === 'target' ? [...cur, ...movable.filter((v) => !cur.includes(v))] : cur.filter((v) => !movable.includes(v));
    if (next.length === cur.length && next.every((v, i) => v === cur[i])) return;
    this.value = next;
    this._ticked = { source: [], target: [] };
    this.field.touch();
    this.emit('pm-change', { value: this.value, values: this.values });
  }
  #tick(side: Side, v: string, on?: boolean) {
    const has = this._ticked[side].includes(v);
    const want = on ?? !has;
    this._ticked = { ...this._ticked, [side]: want ? [...new Set([...this._ticked[side], v])] : this._ticked[side].filter((x) => x !== v) };
  }
  #onKey(side: Side, e: KeyboardEvent) {
    const list = this.#list(side);
    const i = Math.min(this._active[side], list.length - 1);
    const go = (n: number) => {
      e.preventDefault();
      this._active = { ...this._active, [side]: Math.max(0, Math.min(list.length - 1, n)) };
      this.updateComplete.then(() => this.renderRoot.querySelector(`[data-side="${side}"] [data-active]`)?.scrollIntoView({ block: 'nearest' }));
    };
    if (e.key === 'ArrowDown') go(i + 1);
    else if (e.key === 'ArrowUp') go(i - 1);
    else if (e.key === 'Home') go(0);
    else if (e.key === 'End') go(list.length - 1);
    else if (e.key === ' ') { e.preventDefault(); const o = list[i]; if (o && !o.disabled) this.#tick(side, o.value); }
    else if ((e.ctrlKey || e.metaKey) && shortcutKey(e) === 'a') { e.preventDefault(); this._ticked = { ...this._ticked, [side]: list.filter((o) => !o.disabled).map((o) => o.value) }; }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const ticked = this.#ticks(side);
      this.move(ticked.length ? ticked : list[i] ? [list[i].value] : [], side === 'source' ? 'target' : 'source');
    }
  }

  #pane(side: Side) {
    const list = this.#list(side);
    const ticked = this.#ticks(side);
    const active = Math.min(this._active[side], list.length - 1);
    const title = side === 'source' ? defaultMessage(this, 'source-label', this.sourceLabel, 'Available') : defaultMessage(this, 'target-label', this.targetLabel, 'Selected');
    const id = `lb-${side}`;
    return html`<div class="pm-transfer-pane" part="pane" data-side=${side} ?data-readonly=${this.readonly}>
      <div class="pm-transfer-head" aria-live=${side === 'target' ? 'polite' : nothing} aria-atomic="true"><span id="${id}-t">${title}</span><span class="pm-transfer-count">${ticked.length ? translate(this, '{count} of {total}', { count: ticked.length, total: list.length }) : list.length}</span></div>
      ${this.searchable ? html`<div class="pm-transfer-search"><input class="pm-input" data-size="sm" type="search" aria-label=${translate(this, 'Filter {label}', { label: title })} placeholder=${translate(this, 'Filter…')} .value=${this._query[side]}
        ?disabled=${this.off} @input=${(e: On<HTMLInputElement>) => { this._query = { ...this._query, [side]: e.currentTarget.value }; }} /></div>` : nothing}
      <ul class="pm-listbox" role=${list.length ? 'listbox' : 'group'} id=${id} tabindex=${this.off ? -1 : 0} aria-multiselectable=${list.length ? 'true' : nothing} aria-labelledby="l ${id}-t"
        aria-describedby=${side === 'target' ? this.field.describedBy ?? nothing : nothing} aria-readonly=${this.readonly ? 'true' : nothing}
        aria-activedescendant=${list.length ? `${id}-${active}` : nothing} @keydown=${(e: KeyboardEvent) => this.#onKey(side, e)}>
        ${list.map((o, i) => html`<li class="pm-option" role="option" id="${id}-${i}" aria-selected=${String(ticked.includes(o.value))} aria-disabled=${o.disabled || this.off ? 'true' : nothing}
          ?data-active=${i === active} @pointermove=${() => { if (i !== active && !this.off && !this.readonly && !o.disabled) this._active = { ...this._active, [side]: i }; }}
          @click=${() => { if (this.off || o.disabled) return; this._active = { ...this._active, [side]: i }; this.#tick(side, o.value); }}
          @dblclick=${() => { if (!o.disabled) this.move([o.value], side === 'source' ? 'target' : 'source'); }}>
          <span class="pm-option-check" aria-hidden="true">${lineIcon(CHECK)}</span><span class="pm-option-label">${o.label}</span></li>`)}
        ${list.length ? nothing : html`<li class="pm-listbox-empty" role="presentation">${translate(this, this._query[side] ? 'No results' : 'Nothing here')}</li>`}
      </ul>
    </div>`;
  }

  override render() {
    const [name, own] = this.named(this.label, 'Items');
    const targetName = defaultMessage(this, 'target-label', this.targetLabel, 'Selected');
    const source = this.#list('source').filter((o) => !o.disabled).map((o) => o.value);
    const target = this.#list('target').map((o) => o.value);
    const btn = (label: string, arrow: string, values: string[], to: Side) => html`<button type="button" class="pm-button" data-variant="outline" data-tone="neutral" data-size="sm" data-icon
      aria-label=${label} title=${label} ?disabled=${this.off || this.readonly || !values.length} @click=${() => this.move(values, to)}>${lineIcon(arrow)}</button>`;
    return html`<div class="pm-field" part="field">
      <span class=${this.hideLabel || !own ? 'pm-visually-hidden' : 'pm-label'} id="l" part="label" ?data-required=${this.required}>${name}</span>
      <div class="pm-transfer-wrap"><div class="pm-transfer" part="base" role="group" aria-labelledby="l" aria-disabled=${this.off ? 'true' : nothing} ?data-invalid=${this.field.invalid} ?data-readonly=${this.readonly} ?data-disabled=${this.off} style=${this.height ? `--_height: ${cssValue(this.height)}` : nothing}>
        ${this.#pane('source')}
        <div class="pm-transfer-actions">
          ${btn(translate(this, 'Add all to {label}', { label: targetName }), ALL_AFTER, source, 'target')}
          ${btn(translate(this, 'Add ticked to {label}', { label: targetName }), AFTER, this.#ticks('source'), 'target')}
          ${btn(translate(this, 'Remove ticked from {label}', { label: targetName }), BEFORE, this.#ticks('target'), 'source')}
          ${btn(translate(this, 'Remove all from {label}', { label: targetName }), ALL_BEFORE, target, 'source')}
        </div>
        ${this.#pane('target')}
      </div></div>
      ${this.field.messages()}
    </div>`;
  }
}

defineElement('pm-transfer', PmTransfer);

declare global {
  interface HTMLElementTagNameMap {
    'pm-transfer': PmTransfer;
  }
}
