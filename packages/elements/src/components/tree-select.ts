import { composing } from '../composing';
import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { defineElement } from '../base';
import { FieldValidity } from '../field-validity';
import { PmFieldElement, toList } from './field-element';
import { ValueList } from '../value-list';
import { enableSheetDrag } from '../sheet';
import { attachBelow, hidePopup, showPopup } from '../floating';
import { transitionSheet } from '../transition-sheet';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import pickersCss from '../styles/pickers';
import sheetCss from '../styles/sheet';
import type { TransitionName } from '../transition';

export interface TreeOption { value: string; label: string; disabled?: boolean | undefined; children?: TreeOption[] }
type Row = { option: TreeOption; depth: number; parent?: TreeOption | undefined };

const leaves = (o: TreeOption): string[] => (o.children?.length ? o.children.flatMap(leaves) : o.disabled ? [] : [o.value]);

export interface PmTreeSelectEvents { 'pm-change': { value: string; values: string[] } }

/**
 * Tree select: choose from a hierarchy shown as an expandable tree in a dropdown (folders, departments, categories).
 *
 * Single choice by default; `multiple` adds tick boxes, and ticking a parent ticks everything under it. Up and
 * Down move, Right opens a branch, Left closes it, Enter or Space chooses, typing in the search box filters.
 * `value` is the choice, or the ticked items joined with commas when `multiple`; `values` is the same as a list.
 * Form-associated: submits the value (one entry per ticked item when `multiple`).
 * @tag pm-tree-select
 * @fires pm-change - The selection changed. `detail.value` is `detail.values` joined with commas.
 * @example <pm-tree-select label="Folder" name="folder" options='[{"value":"docs","label":"Documents","children":[{"value":"inv","label":"Invoices"}]}]'></pm-tree-select>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its tree opens and closes (default scale, from the field; a phone sheet slides up).
 */
export class PmTreeSelect extends PmFieldElement<PmTreeSelectEvents> {
  static override componentName = 'tree-select';
  static override shadowRootOptions = { ...PmFieldElement.shadowRootOptions, delegatesFocus: true };
  static override styles = [...PmFieldElement.styles, transitionSheet, fieldCss, inputCss, listboxCss, sheetCss, pickersCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    options: { type: Array }, value: {}, multiple: { type: Boolean, reflect: true }, name: { reflect: true }, label: {}, placeholder: {},
    hint: {}, error: {}, size: { reflect: true }, required: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    searchable: { type: Boolean }, expandAll: { type: Boolean, attribute: 'expand-all' }, hideLabel: { type: Boolean, attribute: 'hide-label' },
    _open: { state: true }, _expanded: { state: true }, _active: { state: true }, _query: { state: true },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  /** Nested options: `{ value, label, children? }`. Values must be unique across all levels. */
  declare options: TreeOption[];
  /** The chosen value; with `multiple`, the ticked items (the ones without children) joined with commas. */
  declare value: string;
  /** Allow several choices, with tick boxes. */
  declare multiple: boolean;
  /** Form field name: the value is submitted under it (one entry per ticked item with `multiple`). */
  declare name?: string | undefined;
  /** Visible label (use `hide-label` to hide it visually). */
  declare label: string;
  /** Shown while nothing is chosen. */
  declare placeholder: string;
  /** Help text under the field. */
  declare hint?: string | undefined;
  /** Custom error message. Setting it marks the field invalid. */
  declare error?: string | undefined;
  /** Field size. */
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /** The form cannot be submitted until something is chosen. */
  declare required: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Hide the label visually; it stays the accessible name. */
  declare hideLabel: boolean;
  /** Show a search box that filters the tree. */
  declare searchable: boolean;
  /** Start with every branch open. */
  declare expandAll: boolean;
  declare _open: boolean;
  declare _expanded: string[];
  declare _active: string;
  declare _query: string;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.off && !this.readonly && !this.values.length,
    missingMessage: () => translate(this, 'Please choose an option.'), anchor: () => this.renderRoot.querySelector<HTMLElement>('button'),
  });
  /** The value when first connected (a move in the page is not a new default). */
  #default?: string | undefined;
  #detach?: (() => void) | undefined;

  constructor() {
    super();
    this.options = []; this.value = ''; this.multiple = false; this.label = 'Choose'; this.placeholder = 'Select…';
    this.required = false; this.disabled = false; this.searchable = false; this.expandAll = false; this.hideLabel = false;
    this._open = false; this._expanded = []; this._active = ''; this._query = '';
  }
  override connectedCallback() {
    super.connectedCallback();
    this.#default ??= this.value;
    this.addEventListener('focusout', this.#onFocusOut);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.removeEventListener('focusout', this.#onFocusOut); this.#detach?.(); this.#detach = undefined; }
  /**
   * The chosen values as a list: the ticked items with `multiple`, otherwise the one choice (or none). Setting it
   * sets `value` (joined with commas); read `values` when an option's value can hold a comma. The
   * `values='["a","b"]'` attribute of 0.2.0 still works; prefer `value="a,b"`.
   */
  get values(): string[] {
    if (!this.multiple) return this.value ? [this.value] : [];
    return this.#chosen.read(this.value);
  }
  // Another list can have the same text (['a,b'] and ['a', 'b'] are both "a,b"): it is drawn and sent all the same.
  set values(v: string[]) { this.value = this.#chosen.write(v); this.requestUpdate(); }
  /** The ticked items behind `value`: kept as a list, so a value that holds a comma stays one. */
  #chosen = new ValueList();

  static override get observedAttributes(): string[] { return [...super.observedAttributes, 'values']; }
  override attributeChangedCallback(name: string, old: string | null, value: string | null): void {
    if (name === 'values') { if (value !== null) this.values = toList(value); return; }
    super.attributeChangedCallback(name, old, value);
  }

  formResetCallback() { this.value = this.#default ?? ''; this.resetDone(); }
  formStateRestoreCallback(state: string | File | FormData | null) { this.value = typeof state === 'string' ? state : ''; }

  #onFocusOut = () => { queueMicrotask(() => { if (!this.matches(':focus-within')) this.#close(); }); };
  #all(list = this.options, depth = 0, parent?: TreeOption): Row[] {
    return list.flatMap((option) => [{ option, depth, parent }, ...this.#all(option.children ?? [], depth + 1, option)]);
  }
  /** Rows on screen: open branches only, or every match (with its parents) while searching. */
  #rows(): Row[] {
    const q = this._query.trim().toLowerCase();
    if (q) {
      const keep = new Set<string>();
      const visit = (o: TreeOption, trail: string[]): boolean => {
        const self = o.label.toLowerCase().includes(q);
        const below = (o.children ?? []).map((c) => visit(c, [...trail, o.value])).some(Boolean);
        if (self || below) { keep.add(o.value); for (const t of trail) keep.add(t); }
        return self || below;
      };
      for (const o of this.options) visit(o, []);
      return this.#all().filter((r) => keep.has(r.option.value));
    }
    const walk = (list: TreeOption[], depth: number, parent?: TreeOption): Row[] =>
      list.flatMap((option) => [{ option, depth, parent }, ...(option.children?.length && this._expanded.includes(option.value) ? walk(option.children, depth + 1, option) : [])]);
    return walk(this.options, 0);
  }
  #open() {
    if (this._open || this.off || this.readonly) return;
    if (this.expandAll && !this._expanded.length) this._expanded = this.#all().filter((r) => r.option.children?.length).map((r) => r.option.value);
    // Open the branches that lead to the current choice, so it is visible.
    const chosen = this.multiple ? this.values : this.value ? [this.value] : [];
    const parents = this.#all().filter((r) => r.option.children?.length && leaves(r.option).some((v) => chosen.includes(v)) || (!this.multiple && this.#contains(r.option, this.value))).map((r) => r.option.value);
    this._expanded = [...new Set([...this._expanded, ...parents])];
    this._open = true;
    this._active = (!this.multiple && this.value) || this.#rows().find((r) => !r.option.disabled)?.option.value || '';
    if (this.searchable) this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.pm-tree-search input')?.focus());
  }
  #contains(o: TreeOption, value: string): boolean { return !!value && (o.children ?? []).some((c) => c.value === value || this.#contains(c, value)); }
  #close(focus = false) {
    if (!this._open) return;
    this._open = false; this._query = '';
    if (focus) this.renderRoot.querySelector<HTMLElement>('button')?.focus();
  }
  #toggleBranch(v: string, open?: boolean) {
    const has = this._expanded.includes(v);
    if ((open ?? !has) === has) return;
    this._expanded = has ? this._expanded.filter((x) => x !== v) : [...this._expanded, v];
  }
  /** aria-checked of a row: true, false, or mixed when only part of a branch is ticked. */
  #checked(o: TreeOption): 'true' | 'false' | 'mixed' {
    const own = leaves(o);
    const n = own.filter((v) => this.values.includes(v)).length;
    return n === 0 ? 'false' : n === own.length ? 'true' : 'mixed';
  }
  #choose(o: TreeOption) {
    if (o.disabled) return;
    if (this.multiple) {
      const own = leaves(o);
      if (!own.length) return;
      const all = own.every((v) => this.values.includes(v));
      this.values = all ? this.values.filter((v) => !own.includes(v)) : [...new Set([...this.values, ...own])];
      this.field.touch();
      this.emit('pm-change', { value: this.value, values: this.values });
      return;
    }
    if (o.children?.length) { this.#toggleBranch(o.value); return; }
    this.value = o.value;
    this.field.touch();
    this.emit('pm-change', { value: o.value, values: [o.value] });
    this.#close(true);
  }
  #onKey = (e: KeyboardEvent) => {
    if (composing(e)) return;
    if (!this._open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.#open(); }
      return;
    }
    const rows = this.#rows();
    const i = rows.findIndex((r) => r.option.value === this._active);
    const cur = rows[i];
    const rtl = getComputedStyle(this).direction === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    const inSearch = (e.target as HTMLElement).localName === 'input';
    const step = (dir: 1 | -1) => { for (let k = i + dir; k >= 0 && k < rows.length; k += dir) if (!rows[k]!.option.disabled) { this._active = rows[k]!.option.value; return; } };
    if (e.key === 'ArrowDown') { e.preventDefault(); step(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); step(-1); }
    else if (e.key === 'Home' && !inSearch) { e.preventDefault(); this._active = rows.find((r) => !r.option.disabled)?.option.value ?? ''; }
    else if (e.key === 'End' && !inSearch) { e.preventDefault(); this._active = [...rows].reverse().find((r) => !r.option.disabled)?.option.value ?? ''; }
    else if (e.key === forward && !inSearch) { e.preventDefault(); if (cur?.option.children?.length) { if (this._expanded.includes(cur.option.value)) step(1); else this.#toggleBranch(cur.option.value, true); } }
    else if (e.key === back && !inSearch) { e.preventDefault(); if (cur?.option.children?.length && this._expanded.includes(cur.option.value)) this.#toggleBranch(cur.option.value, false); else if (cur?.parent) this._active = cur.parent.value; }
    else if (e.key === 'Enter' || (e.key === ' ' && !inSearch)) { e.preventDefault(); if (cur) this.#choose(cur.option); }
    else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.#close(true); }
    else if (e.key === 'Tab') this.#close();
  };

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    if (this.multiple) {
      const data = new FormData();
      if (this.name) for (const v of this.values) data.append(this.name, v);
      this.internals.setFormValue(this.name && this.values.length ? data : null, this.#chosen.state(this.value));
    } else this.internals.setFormValue(this.value || null);
    const popup = this.renderRoot.querySelector<HTMLElement>('.pm-listbox-popup');
    const trigger = this.renderRoot.querySelector<HTMLElement>('button');
    if (!popup || !trigger) return;
    if (this._open) {
      showPopup(popup);
      this.#detach ??= attachBelow(popup, trigger, { sheet: true, drag: (el) => enableSheetDrag(el, () => this.#close(true)) });
      this.renderRoot.querySelector('[data-active]')?.scrollIntoView({ block: 'nearest' });
    } else { this.#detach?.(); this.#detach = undefined; hidePopup(popup); }
  }

  override render() {
    const label = defaultMessage(this, 'label', this.label, 'Choose');
    const flat = this.#all();
    const labelOf = (v: string) => flat.find((r) => r.option.value === v)?.option.label ?? v;
    const text = this.multiple ? (this.values.length === 1 ? labelOf(this.values[0]!) : this.values.length ? `${labelOf(this.values[0]!)} and ${this.values.length - 1} more` : '') : this.value ? labelOf(this.value) : '';
    const rows = this._open ? this.#rows() : [];
    const searching = !!this._query.trim();
    const invalid = this.field.invalid;
    return html`<div class="pm-field" part="field">
      <span class=${this.hideLabel ? 'pm-visually-hidden' : 'pm-label'} id="l" part="label" ?data-required=${this.required}>${label}</span>
      <button type="button" class="pm-input pm-picker-trigger" part="base" data-size=${this.size ?? nothing} role="combobox" aria-haspopup="tree" aria-expanded=${String(this._open)} aria-controls="tree"
        aria-labelledby="l v" aria-describedby=${this.field.describedBy ?? nothing} aria-invalid=${invalid ? 'true' : nothing} aria-readonly=${this.readonly ? 'true' : nothing} ?disabled=${this.off}
        aria-activedescendant=${this._open && this._active && !this.searchable ? `t-${this._active}` : nothing}
        @click=${() => (this._open ? this.#close() : this.#open())} @keydown=${this.#onKey}>
        <span class="pm-picker-value" id="v" ?data-placeholder=${!text}>${text || defaultMessage(this, 'placeholder', this.placeholder, 'Select…')}</span>
        ${this.multiple && this.values.length > 1 ? html`<span class="pm-picker-count" aria-hidden="true">${this.values.length}</span>` : nothing}
      </button>
      <div class="pm-listbox-popup pm-tree-panel" popover="manual" part="popup" @pointerdown=${(e: Event) => { if ((e.target as HTMLElement).localName !== 'input') e.preventDefault(); }}>
        ${this.searchable ? html`<div class="pm-tree-search"><input class="pm-input" data-size="sm" type="search" placeholder=${translate(this, 'Search…')} aria-label=${translate(this, 'Search {label}', { label })} role="combobox" aria-expanded="true" aria-controls="tree"
          aria-activedescendant=${this._active ? `t-${this._active}` : nothing} .value=${this._query}
          @input=${(e: Event) => { this._query = (e.target as HTMLInputElement).value; this.updateComplete.then(() => { this._active = this.#rows().find((r) => !r.option.disabled)?.option.value ?? ''; }); }} @keydown=${this.#onKey} /></div>` : nothing}
        <ul class="pm-listbox" id="tree" role=${rows.length ? 'tree' : 'group'} aria-labelledby="l" aria-multiselectable=${this.multiple && rows.length ? 'true' : nothing}>
          ${rows.map(({ option: o, depth }) => {
            const branch = !!o.children?.length;
            const open = searching || this._expanded.includes(o.value);
            return html`<li class="pm-option" role="treeitem" id="t-${o.value}" style="--_depth: ${depth}" aria-level=${depth + 1} aria-disabled=${o.disabled ? 'true' : nothing}
              aria-expanded=${branch ? String(open) : nothing}
              aria-checked=${this.multiple ? this.#checked(o) : nothing} aria-selected=${this.multiple ? nothing : String(o.value === this.value)}
              ?data-active=${o.value === this._active}
              @click=${() => { this._active = o.value; this.#choose(o); }}>
              <span class="pm-tree-twist" aria-hidden="true" ?data-open=${open} ?data-leaf=${!branch}
                @click=${(e: Event) => { if (!branch) return; e.stopPropagation(); this._active = o.value; this.#toggleBranch(o.value); }}></span>
              ${this.multiple ? html`<span class="pm-tree-box" aria-hidden="true"></span>` : nothing}
              <span class="pm-option-label">${o.label}</span></li>`;
          })}
          ${rows.length || !this._open ? nothing : html`<li class="pm-listbox-empty" role="presentation">${translate(this, 'No matches')}</li>`}
        </ul>
      </div>
      ${this.field.messages()}
    </div>`;
  }
}

defineElement('pm-tree-select', PmTreeSelect);

declare global {
  interface HTMLElementTagNameMap {
    'pm-tree-select': PmTreeSelect;
  }
}
