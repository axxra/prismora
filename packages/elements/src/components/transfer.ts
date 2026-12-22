import { defaultMessage, msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { defineElement } from '../base';
import { FieldValidity } from '../field-validity';
import { PmFieldElement, toList } from './field-element';
import { transitionSheet } from '../transition-sheet';
import buttonCss from '../styles/button';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import pickersCss from '../styles/pickers';

export interface TransferOption { value: string; label: string; disabled?: boolean | undefined }
type Side = 'source' | 'target';

export interface PmTransferEvents { 'pm-change': { value: string; values: string[] } }


/**
 * Transfer list: move items between "available" and "selected" (assign permissions, pick table columns).
 *
 * Tick items and use the arrow buttons, or double-click an item to move it. In each list: Up and Down move, Space
 * ticks, Enter moves the ticked items across, Ctrl+A ticks all. `value` is the selected values joined with commas,
 * `values` the same as a list. Form-associated: submits one entry per selected item.
 * @tag pm-transfer
 * @fires pm-change - The selection changed. `detail.value` is `detail.values` joined with commas.
 * @example <pm-transfer label="Columns" name="columns" options='[{"value":"name","label":"Name"},{"value":"email","label":"Email"}]' value="name"></pm-transfer>
 */
export class PmTransfer extends PmFieldElement<PmTransferEvents> {
  static override componentName = 'transfer';
  static override styles = [...PmFieldElement.styles, toneCss, transitionSheet, fieldCss, inputCss, buttonCss, listboxCss, pickersCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = {
    options: { type: Array }, value: {}, name: { reflect: true }, label: {}, hint: {}, error: {},
    required: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true }, searchable: { type: Boolean },
    sourceLabel: { attribute: 'source-label' }, targetLabel: { attribute: 'target-label' }, height: {}, hideLabel: { type: Boolean, attribute: 'hide-label' },
    _ticked: { state: true }, _active: { state: true }, _query: { state: true },
  };
  /** Every item that can be chosen. */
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
  /** Custom error message. Setting it marks the field invalid. */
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
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.#values.length && !this.off && !this.readonly,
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
  formStateRestoreCallback(state: string | File | FormData | null) { this.value = typeof state === 'string' ? state : ''; }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (!changed.has('options') && !changed.has('value')) return;
    const previous = changed.get('options');
    if (!this.options.length && !(Array.isArray(previous) && previous.length)) return;
    const offered = new Set(this.options.map(item => item.value));
    const retained = (values: string[]) => values.filter(value => offered.has(value));
    const next = retained(this.#values);
    if (next.length !== this.#values.length) this.values = next;
    this._ticked = { source: retained(this._ticked.source), target: retained(this._ticked.target) };
  }
  protected override updated() {
    const data = new FormData();
    if (this.name) for (const v of this.#values) data.append(this.name, v);
    this.internals.setFormValue(this.name && this.#values.length ? data : null, JSON.stringify(this.#values));
  }

  #list(side: Side): TransferOption[] {
    const chosen = new Set(this.#values);
    const all = side === 'target'
      ? this.#values.map((v) => this.options.find((o) => o.value === v)).filter((o): o is TransferOption => !!o)
      : this.options.filter((o) => !chosen.has(o.value));
    const q = this._query[side].trim().toLowerCase();
    return q ? all.filter((o) => o.label.toLowerCase().includes(q)) : all;
  }
  /** Move values to the selected list (`to = 'target'`) or back (`'source'`). */
  move(values: string[], to: Side) {
    if (this.off || this.readonly || !values.length) return;
    const cur = this.#values;
    const movable = values.filter((v) => !this.options.find((o) => o.value === v)?.disabled);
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
    else if (e.key === 'a' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); this._ticked = { ...this._ticked, [side]: list.filter((o) => !o.disabled).map((o) => o.value) }; }
    else if (e.key === 'Enter') {
      e.preventDefault();
      const ticked = this._ticked[side];
      this.move(ticked.length ? ticked : list[i] ? [list[i]!.value] : [], side === 'source' ? 'target' : 'source');
    }
  }

  #pane(side: Side) {
    const list = this.#list(side);
    const ticked = this._ticked[side];
    const active = Math.min(this._active[side], list.length - 1);
    const title = side === 'source' ? defaultMessage(this, 'source-label', this.sourceLabel, 'Available') : defaultMessage(this, 'target-label', this.targetLabel, 'Selected');
    const id = `lb-${side}`;
    return html`<div class="pm-transfer-pane" part="pane" data-side=${side}>
      <div class="pm-transfer-head"><span id="${id}-t">${title}</span><span class="pm-transfer-count">${ticked.length ? translate(this, '{count} of {total}', { count: ticked.length, total: list.length }) : list.length}</span></div>
      ${this.searchable ? html`<div class="pm-transfer-search"><input class="pm-input" data-size="sm" type="search" aria-label=${translate(this, 'Filter {label}', { label: title })} placeholder=${translate(this, 'Filter…')} .value=${this._query[side]}
        ?disabled=${this.off} @input=${(e: Event) => { this._query = { ...this._query, [side]: (e.target as HTMLInputElement).value }; }} /></div>` : nothing}
      <ul class="pm-listbox" role=${list.length ? 'listbox' : 'group'} id=${id} tabindex=${this.off ? -1 : 0} aria-multiselectable=${list.length ? 'true' : nothing} aria-labelledby="l ${id}-t"
        aria-describedby=${side === 'target' ? this.field.describedBy ?? nothing : nothing} aria-readonly=${this.readonly ? 'true' : nothing}
        aria-activedescendant=${list.length ? `${id}-${active}` : nothing} @keydown=${(e: KeyboardEvent) => this.#onKey(side, e)}>
        ${list.map((o, i) => html`<li class="pm-option" role="option" id="${id}-${i}" aria-selected=${String(ticked.includes(o.value))} aria-disabled=${o.disabled ? 'true' : nothing}
          ?data-active=${i === active}
          @click=${() => { if (this.off || o.disabled) return; this._active = { ...this._active, [side]: i }; this.#tick(side, o.value); }}
          @dblclick=${() => { if (!o.disabled) this.move([o.value], side === 'source' ? 'target' : 'source'); }}>
          <span class="pm-option-check" aria-hidden="true">✓</span><span class="pm-option-label">${o.label}</span></li>`)}
        ${list.length ? nothing : html`<li class="pm-listbox-empty" role="presentation">${this._query[side] ? translate(this, 'No matches') : side === 'target' ? translate(this, 'Nothing selected') : translate(this, 'Nothing left')}</li>`}
      </ul>
    </div>`;
  }

  override render() {
    const targetName = defaultMessage(this, 'target-label', this.targetLabel, 'Selected');
    const source = this.#list('source').filter((o) => !o.disabled).map((o) => o.value);
    const target = this.#list('target').map((o) => o.value);
    const btn = (label: string, glyph: string, values: string[], to: Side) => html`<button type="button" class="pm-button" data-variant="outline" data-tone="neutral" data-size="sm" data-icon
      aria-label=${label} title=${label} ?disabled=${this.off || this.readonly || !values.length} @click=${() => this.move(values, to)}><span aria-hidden="true">${glyph}</span></button>`;
    return html`<div class="pm-field" part="field">
      <span class=${this.hideLabel ? 'pm-visually-hidden' : 'pm-label'} id="l" part="label" ?data-required=${this.required}>${defaultMessage(this, 'label', this.label, 'Items')}</span>
      <div class="pm-transfer-wrap"><div class="pm-transfer" part="base" role="group" aria-labelledby="l" ?data-invalid=${this.field.invalid} ?data-readonly=${this.readonly} style=${this.height ? `--_height: ${this.height}` : nothing}>
        ${this.#pane('source')}
        <div class="pm-transfer-actions">
          ${btn(translate(this, 'Add all to {label}', { label: targetName }), '»', source, 'target')}
          ${btn(translate(this, 'Add ticked to {label}', { label: targetName }), '›', this._ticked.source, 'target')}
          ${btn(translate(this, 'Remove ticked from {label}', { label: targetName }), '‹', this._ticked.target, 'source')}
          ${btn(translate(this, 'Remove all from {label}', { label: targetName }), '«', target, 'source')}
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
