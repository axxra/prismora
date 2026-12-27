import { holds } from '../event-target';
import { held } from '../composing';
import { defaultMessage, msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { type Size, defineElement } from '../base';
import { normalizeOptions, textOf } from '../choices';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import { enableSheetDrag } from '../sheet';
import { attachBelow, hidePopup, showPopup } from '../floating';
import { lineIcon } from '../named-icon';
import { reducedMotion } from '../reduced-motion';
import { CHECK } from '../shapes';
import { transitionSheet } from '../transition-sheet';
import fieldCss from '../styles/field';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import pickersCss from '../styles/pickers';
import sheetCss from '../styles/sheet';
import type { TransitionName } from '../transition';

export interface CascaderOption { value: string; label: string; disabled?: boolean | undefined; children?: CascaderOption[] }

/** The chain of options from the top level down to `value`, or an empty list. */
export function optionPath<T extends { value: string; children?: T[] }>(options: T[], value: string | undefined): T[] {
  if (value === undefined || value === '') return [];
  for (const o of options) {
    if (o.value === value) return [o];
    const rest = optionPath(o.children ?? [], value);
    if (rest.length) return [o, ...rest];
  }
  return [];
}

export interface PmCascaderEvents { 'pm-change': { value: string; path: string[] } }

/**
 * Cascader: choose one item from nested lists, one column per level (country, region, city; category, subcategory).
 *
 * Up and Down move within a column, Right opens the next level, Left goes back, Enter chooses. By default only
 * the last level can be chosen; `any-level` lets a parent be the answer. Form-associated: submits the chosen value.
 * Where the levels do not fit side by side (a phone), the list scrolls sideways, and a level that opens comes into view.
 *
 * The `value` is kept while `options` change. When no option has it the field shows the placeholder and submits
 * nothing, and when one has it again it is chosen again.
 * @tag pm-cascader
 * @fires pm-change - A value was chosen or cleared.
 * @example <pm-cascader label="Location" name="city" options='[{"value":"de","label":"Germany","children":[{"value":"ber","label":"Berlin"}]}]'></pm-cascader>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its panel opens and closes (default scale, from the field; a phone sheet slides up).
 */
export class PmCascader extends PmFieldElement<PmCascaderEvents> {
  static override componentName = 'cascader';
  static override shadowRootOptions = { ...PmFieldElement.shadowRootOptions, delegatesFocus: true };
  static override styles = [...PmFieldElement.styles, transitionSheet, fieldCss, inputCss, listboxCss, sheetCss, pickersCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    options: { type: Array }, value: {}, name: { reflect: true }, label: {}, placeholder: {}, hint: {}, error: {}, size: { reflect: true },
    required: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true }, anyLevel: { type: Boolean, attribute: 'any-level' },
    separator: {}, hideLabel: { type: Boolean, attribute: 'hide-label' }, _open: { state: true }, _trail: { state: true }, _point: { state: true },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  /** Nested options: `{ value, label, children? }`. Values must be unique across all levels, and are compared as text: `1` is the same as `"1"`. */
  declare options: CascaderOption[];
  /** Value of the chosen option. */
  declare value: string;
  /** Form field name: the value is submitted under it. */
  declare name?: string | undefined;
  /** Visible label (use `hide-label` to hide it visually). */
  declare label: string;
  /** Shown while nothing is chosen. */
  declare placeholder: string;
  /** Help text under the field. */
  declare hint?: string | undefined;
  /** Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  /** Field size. */
  declare size?: Size | undefined;
  /** The form cannot be submitted until a value is chosen. */
  declare required: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Hide the label visually; it stays the accessible name. */
  declare hideLabel: boolean;
  /** Let options that have children be chosen too (Enter or a second click). */
  declare anyLevel: boolean;
  /** Text between the levels in the field (default " / "). */
  declare separator: string;
  declare _open: boolean;
  /** Highlighted option per column: values from the top level down. The last entry is the keyboard cursor. */
  declare _trail: string[];
  /** The option under the mouse: the highlighted one, and the columns stay as they are on the way to it. */
  declare _point?: { value: string; depth: number } | undefined;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.path.length && !this.off && !this.readonly,
    missingMessage: () => translate(this, 'Please choose an option.'), anchor: () => this.renderRoot.querySelector<HTMLElement>('button'),
  });
  /** The value when first connected (a move in the page is not a new default). */
  #default?: string | undefined;
  #detach?: (() => void) | undefined;

  constructor() {
    super();
    this.options = []; this.value = ''; this.label = 'Choose'; this.placeholder = 'Select…'; this.required = false; this.disabled = false;
    this.anyLevel = false; this.separator = ' / '; this.hideLabel = false; this._open = false; this._trail = [];
  }
  override connectedCallback() { super.connectedCallback(); this.#default ??= this.value; this.addEventListener('focusout', this.#onFocusOut); }
  override disconnectedCallback() { super.disconnectedCallback(); this.removeEventListener('focusout', this.#onFocusOut); this.#detach?.(); this.#detach = undefined; }
  formResetCallback() { this.value = this.#default ?? ''; this.resetDone(); }
  protected override restore(text: string) { this.value = text; }

  get #options(): CascaderOption[] { return normalizeOptions(this.options); }
  /** The chosen option and its parents, top level first; empty while no option has the value. */
  get path(): CascaderOption[] { return optionPath(this.#options, textOf(this.value)); }

  #onFocusOut = (e: FocusEvent) => { if (!holds(this, e.relatedTarget)) queueMicrotask(() => { if (!this.matches(':focus-within')) this.#close(); }); };
  #open() {
    if (this._open || this.off || this.readonly) return;
    const path = this.path.map((o) => o.value);
    this._trail = path.length ? path : this.#options.length ? [this.#firstEnabled(this.#options)] : [];
    this._open = true;
  }
  #close(focus = false) {
    if (!this._open) return;
    this._open = false; this._point = undefined;
    if (focus) this.renderRoot.querySelector<HTMLElement>('button')?.focus();
  }
  #firstEnabled(list: CascaderOption[]): string { return (list.find((o) => !o.disabled) ?? list[0])?.value ?? ''; }
  /** Columns to show: the top level, then the children of each highlighted option. */
  #columns(): CascaderOption[][] {
    let list = this.#options;
    const cols = [list];
    for (const v of this._trail) {
      const o = list.find((x) => x.value === v);
      if (!o?.children?.length) break;
      cols.push(list = o.children);
    }
    return cols;
  }
  #choose(o: CascaderOption) {
    if (o.disabled) return;
    this.value = o.value;
    this.field.touch();
    this.emit('pm-change', { value: o.value, path: this.path.map((p) => p.value) });
    this.#close(true);
  }
  /** Clear the value. */
  clear() { if (!textOf(this.value)) return; this.value = ''; this.emit('pm-change', { value: '', path: [] }); }

  /** The arrow keys go on from the option under the mouse. */
  #goTo(p = this._point) {
    if (p) this._trail = [...this._trail.slice(0, p.depth), p.value];
    this._point = undefined;
  }
  #onKey = (e: KeyboardEvent) => {
    if (held(e)) return;
    if (!this._open) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); this.#open(); }
      return;
    }
    this.#goTo();
    const cols = this.#columns();
    // The cursor is the last highlighted option; its column is the one that contains it.
    const depth = Math.max(0, this._trail.length - 1);
    const col = cols[depth] ?? [];
    const i = col.findIndex((o) => o.value === this._trail[depth]);
    const cur = col[i];
    const rtl = getComputedStyle(this).direction === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    const move = (dir: 1 | -1) => {
      for (let k = i + dir; k >= 0 && k < col.length; k += dir) { const o = col[k]; if (o && !o.disabled) { this._trail = [...this._trail.slice(0, depth), o.value]; return; } }
    };
    if (e.key === 'ArrowDown') { e.preventDefault(); move(1); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); move(-1); }
    else if (e.key === forward) { e.preventDefault(); if (cur?.children?.length && !cur.disabled) this._trail = [...this._trail, this.#firstEnabled(cur.children)]; }
    else if (e.key === back) { e.preventDefault(); if (depth > 0) this._trail = this._trail.slice(0, depth); }
    else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (!cur || cur.disabled) return;
      if (cur.children?.length && !this.anyLevel) this._trail = [...this._trail, this.#firstEnabled(cur.children)];
      else this.#choose(cur);
    } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.#close(true); }
    else if (e.key === 'Tab') this.#close();
  };
  #click(o: CascaderOption, depth: number) {
    if (o.disabled) return;
    const already = this._trail[depth] === o.value;
    this.#goTo({ value: o.value, depth });
    if (!o.children?.length || (this.anyLevel && already)) { this.#choose(o); return; }
    // The next choice is in the column that opened, which can be past the edge: a finger has no arrow key to follow.
    // (The panel's last child is not a column while it is a sheet: hold-page.ts.)
    void this.updateComplete.then(() => this.renderRoot.querySelector('.pm-cascader-panel > ul:last-of-type')?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: reducedMotion(this) ? 'auto' : 'smooth' }));
  }

  /** A value that no option has is not sent; as the form's state it still comes back with the page. */
  protected override syncFormValue() { this.setFormValue(this.path.at(-1)?.value ?? null, textOf(this.value)); }
  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    const popup = this.renderRoot.querySelector<HTMLElement>('.pm-listbox-popup');
    const trigger = this.renderRoot.querySelector<HTMLElement>('button');
    if (!popup || !trigger) return;
    if (this._open) {
      showPopup(popup);
      this.#detach ??= attachBelow(popup, trigger, { matchWidth: false, sheet: true, drag: (el) => enableSheetDrag(el, () => this.#close(true)) });
      // Only when the highlight moved: a column swiped to stays where it is when something else is drawn.
      if (changed.has('_open') || changed.has('_trail') || changed.has('options')) for (const el of this.renderRoot.querySelectorAll('[data-active], [data-open]')) el.scrollIntoView({ block: 'nearest', inline: 'nearest' });
    } else { this.#detach?.(); this.#detach = undefined; hidePopup(popup); }
  }

  override render() {
    const [label, own] = this.named(this.label, 'Choose');
    const path = this.path;
    const value = path.at(-1)?.value;
    const cols = this._open ? this.#columns() : [];
    const cursor = this._point?.value ?? this._trail[this._trail.length - 1];
    const invalid = this.field.invalid;
    return html`<div class="pm-field" part="field">
      <span class=${this.hideLabel || !own ? 'pm-visually-hidden' : 'pm-label'} id="l" part="label" ?data-required=${this.required}>${label}</span>
      <button type="button" class="pm-input pm-picker-trigger" part="base" data-size=${this.size ?? nothing} role="combobox" aria-haspopup="tree" aria-expanded=${String(this._open)} aria-controls="pop"
        aria-labelledby="l v" aria-describedby=${this.field.describedBy ?? nothing} aria-invalid=${invalid ? 'true' : nothing} aria-readonly=${this.readonly ? 'true' : nothing} ?disabled=${this.off}
        aria-activedescendant=${this._open && cursor ? `o-${cursor}` : nothing}
        @click=${() => (this._open ? this.#close() : this.#open())} @keydown=${this.#onKey}>
        <span class="pm-picker-value" id="v" ?data-placeholder=${!path.length}>${path.length ? path.map((o) => o.label).join(this.separator) : defaultMessage(this, 'placeholder', this.placeholder, 'Select…')}</span>
      </button>
      <div class="pm-listbox-popup pm-cascader-panel" id="pop" popover="manual" part="popup" role="tree" aria-labelledby="l" @pointerdown=${(e: Event) => e.preventDefault()} @pointerleave=${() => (this._point = undefined)}>
        ${cols.map((col, depth) => html`<ul class="pm-listbox" role="group">
          ${col.map((o) => html`<li class="pm-option" role="treeitem" id="o-${o.value}" aria-selected=${String(o.value === value)} aria-disabled=${o.disabled ? 'true' : nothing}
            aria-expanded=${o.children?.length ? String(this._trail[depth] === o.value && depth < this._trail.length - 1) : nothing}
            ?data-branch=${!!o.children?.length} ?data-open=${!!o.children?.length && this._trail[depth] === o.value && o.value !== cursor} ?data-active=${o.value === cursor}
            @pointermove=${() => { if (o.value !== cursor && !o.disabled) this._point = { value: o.value, depth }; }}
            @click=${() => this.#click(o, depth)}><span class="pm-option-check" aria-hidden="true">${lineIcon(CHECK)}</span><span class="pm-option-label">${o.label}</span></li>`)}
        </ul>`)}
      </div>
      ${this.field.messages()}
    </div>`;
  }
}

defineElement('pm-cascader', PmCascader);

declare global {
  interface HTMLElementTagNameMap {
    'pm-cascader': PmCascader;
  }
}
