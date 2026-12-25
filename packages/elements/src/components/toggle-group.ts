import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, type Size, defineElement } from '../base';
import { shownValues, textOf, withHidden } from '../choices';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import { nameHost } from '../named-host';
import fieldCss from '../styles/field';
import toggleCss from '../styles/toggle';
import { childrenState } from '../slot';
import { ValueList } from '../value-list';

export interface PmToggleGroupEvents { 'pm-change': { value: string; values: string[] } }

/**
 * Toggle button group (text formatting, filters, view options).
 *
 * Single selection by default (click again to clear); `multiple` allows several. Value is the pressed toggles'
 * values, comma-separated with `multiple` (`values` is the same as a list). Arrow keys move between toggles (roving tabindex), Space/Enter toggles.
 * Form-associated.
 *
 * The value is kept while the toggles change. One that no toggle has is not pressed, sent or counted, and is
 * pressed again when a toggle has it.
 * @tag pm-toggle-group
 * @slot - `pm-toggle` elements.
 * @fires pm-change - Pressed toggles changed. `detail.value` is `detail.values` joined with commas.
 * @example <pm-toggle-group label="Text style" multiple value="bold"><pm-toggle value="bold">B</pm-toggle><pm-toggle value="italic">I</pm-toggle></pm-toggle-group>
 */
export class PmToggleGroup extends PmFieldElement<PmToggleGroupEvents> {
  static override componentName = 'toggle-group';
  static override styles = [...PmFieldElement.styles, fieldCss, toggleCss, css`:host { display: inline-flex; vertical-align: middle; } .pm-field { justify-items: start; }`];
  static override properties: PropertyDeclarations = { hint: {}, error: {}, values: { attribute: false, noAccessor: true, state: true },
    value: { reflect: true }, name: { reflect: true }, label: {}, multiple: { type: Boolean }, required: { type: Boolean, reflect: true },
    size: { reflect: true }, variant: { reflect: true }, orientation: { reflect: true }, disabled: { type: Boolean, reflect: true },
  };
  /** Pressed value(s); comma-separated with `multiple`. */
  declare value: string;
  /** Form field name: the value is submitted under it (one entry per pressed toggle with `multiple`). */
  declare name?: string | undefined;
  /** Accessible name of the group (not shown on screen). */
  declare label?: string | undefined;
  /** Allow several toggles to be pressed at once. */
  declare multiple: boolean;
  /**
   * At least one toggle must be pressed: the form cannot be submitted while none is. In single mode the pressed
   * toggle also cannot be clicked off (another one can still be chosen).
   */
  declare required: boolean;
  /** Toggle size. */
  declare size?: Size | undefined;
  /** Look of the toggles. */
  declare variant?: 'outline' | 'ghost' | 'soft' | undefined;
  /** Lay the toggles out in a row (default) or a column. */
  declare orientation?: 'horizontal' | 'vertical' | undefined;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Help text under the field, linked to it for screen readers. */
  declare hint?: string | undefined;
  /** Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.#shown().length && !this.off && !this.readonly,
    missingMessage: () => translate(this, 'Please choose an option.'), anchor: () => this.#toggles().find((t) => t.tabIndex === 0),
  });
  /** The value when first connected: `value` is reflected, so on a move the attribute is the current one. */
  #default?: string | undefined;
  constructor() { super(); this.value = ''; this.multiple = false; this.required = false; this.disabled = false; }

  #pressed = new ValueList();
  /**
   * The pressed values as a list, each exactly as its toggle has it. Setting it sets `value` (joined with commas);
   * read `values` when a toggle's value can hold a comma. The list also holds a value that no toggle has now.
   */
  get values(): string[] { return this.#pressed.read(this.value, this.multiple); }
  // Another list can have the same text (['a,b'] and ['a', 'b'] are both "a,b"): it is drawn and sent all the same.
  set values(v: string[]) { this.value = this.#pressed.write(v); this.requestUpdate(); }

  override connectedCallback() {
    super.connectedCallback();
    this.#default ??= this.getAttribute('value') ?? '';
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('click', this.#onClick);
  }
  formResetCallback() { this.value = this.#default ?? ''; this.resetDone(); }
  protected override restore(text: string) { this.value = this.multiple ? this.#pressed.write(text) : text; }

  #toggles() { return [...this.querySelectorAll<PmToggle>(':scope > pm-toggle')]; }
  #offered() { return new Set(this.#toggles().map((t) => textOf(t.value))); }
  /** The held values that a toggle has now: what is pressed, sent and counted (see choices.ts). */
  #shown() { return shownValues(this.values, this.#offered()); }

  override render() {
    const group = html`<div class="pm-toggle-group" part="base" role="group" aria-label=${this.named(this.label)[0] || nothing} ?data-readonly=${this.readonly} data-size=${this.size ?? nothing}
      aria-describedby=${this.field.describedBy ?? nothing}
      data-variant=${this.variant ?? nothing} data-orientation=${this.orientation ?? nothing}><slot @slotchange=${childrenState(this).changed}></slot></div>`;
    return this.hint || this.field.message ? html`<div class="pm-field" part="field">${group}${this.field.messages()}</div>` : group;
  }
  protected override updated(changed: PropertyValues<this>) {
    this.#sync();
    // The toggles draw the group's size and look.
    if (changed.has('size') || changed.has('variant')) for (const t of this.#toggles()) t.requestUpdate?.();
    super.updated(changed);
  }
  /** A held value that no toggle has is not sent; as the form's state it still comes back with the page. */
  protected override syncFormValue() {
    const shown = this.#shown();
    if (this.multiple && this.name) {
      const fd = new FormData();
      for (const v of shown) fd.append(this.name, v);
      this.setFormValue(fd, this.#pressed.state(this.value));
    } else this.setFormValue(shown.join(',') || null, textOf(this.value));
  }
  #sync() {
    const ts = this.#toggles();
    const shown = this.#shown();
    const pressed = (t: PmToggle) => shown.includes(textOf(t.value));
    const focusable = ts.find((t) => pressed(t) && !t.disabled) ?? ts.find((t) => !t.disabled);
    for (const t of ts) {
      t.pressed = pressed(t);
      t.groupDisabled = this.off;
      t.groupReadonly = this.readonly;
      t.tabIndex = t === focusable && !this.off ? 0 : -1;
    }
  }

  #toggle(t: PmToggle) {
    if (t.disabled || this.off || this.readonly) return;
    const value = textOf(t.value);
    const offered = this.#offered();
    const shown = this.#shown();
    const on = !shown.includes(value);
    if (!on && !this.multiple && this.required) return;
    // In the order of the toggles.
    const next = [...offered].filter((v) => (v === value ? on : this.multiple && shown.includes(v)));
    this.values = this.multiple ? withHidden(next, this.values, offered) : next;
    this.field.touch();
    this.emit('pm-change', { value: this.value, values: this.values });
  }

  #onClick = (e: Event) => {
    const t = (e.target as Element).closest?.('pm-toggle');
    if (t instanceof PmToggle && t.parentElement === this) this.#toggle(t);
  };
  #onKey = (e: KeyboardEvent) => {
    const ts = this.#toggles().filter((t) => !t.disabled);
    const cur = (e.target as Element).closest?.('pm-toggle') as PmToggle | null;
    const i = cur ? ts.indexOf(cur) : -1;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const step = { ArrowRight: rtl ? -1 : 1, ArrowDown: 1, ArrowLeft: rtl ? 1 : -1, ArrowUp: -1 }[e.key];
    let next: PmToggle | undefined;
    if (step) next = ts[(i + step + ts.length) % ts.length];
    else if (e.key === 'Home') next = ts[0];
    else if (e.key === 'End') next = ts[ts.length - 1];
    else if ((e.key === ' ' || e.key === 'Enter') && cur) { e.preventDefault(); this.#toggle(cur); return; }
    if (!next) return;
    e.preventDefault();
    for (const t of ts) t.tabIndex = t === next ? 0 : -1;
    next.focus();
  };
}

export interface PmToggleEvents { 'pm-change': { pressed: boolean } }

/**
 * One toggle button (aria-pressed). Use inside `pm-toggle-group`, or standalone as an on/off button.
 * @tag pm-toggle
 * @slot - Label (text and/or icon). Icon-only toggles need `label`.
 * @fires pm-change - Standalone toggle changed.
 * @example <pm-toggle label="Bold"><pm-icon name="bold"></pm-icon></pm-toggle>
 */
export class PmToggle extends PmElement<PmToggleEvents> {
  static override componentName = 'toggle';
  static override styles = [...PmFieldElement.styles, toggleCss, css`:host { display: inline-flex; vertical-align: middle; border-radius: var(--_corner, var(--pm-radius-control)); outline: none; }
    :host(:focus-visible) { position: relative; z-index: 1; } :host(:focus-visible) .pm-toggle { outline: var(--pm-ring); outline-offset: var(--pm-ring-offset, 2px); } .pm-toggle { inline-size: 100%; }`];
  static override properties: PropertyDeclarations = {
    value: { reflect: true }, label: {}, pressed: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true },
    size: { reflect: true }, variant: { reflect: true }, groupDisabled: { type: Boolean, attribute: false }, groupReadonly: { type: Boolean, attribute: false },
  };
  declare value: string;
  /** Accessible name for icon-only toggles. */
  declare label?: string | undefined;
  /** Whether the toggle is on. */
  declare pressed: boolean;
  declare disabled: boolean;
  declare size?: Size | undefined;
  declare variant?: 'outline' | 'ghost' | 'soft' | undefined;
  declare groupDisabled: boolean;
  declare groupReadonly: boolean;
  constructor() { super(); this.value = ''; this.pressed = false; this.disabled = false; this.groupDisabled = false; this.groupReadonly = false; }
  get #standalone() { return !(this.parentElement instanceof PmToggleGroup); }
  override connectedCallback() {
    super.connectedCallback();
    this.setAttribute('role', 'button');
    if (!this.hasAttribute('tabindex')) this.tabIndex = 0;
    this.addEventListener('click', this.#onClick);
    this.addEventListener('keydown', this.#onKey);
  }
  #onClick = () => {
    if (!this.#standalone || this.disabled) return;
    this.pressed = !this.pressed;
    this.emit('pm-change', { pressed: this.pressed });
  };
  #onKey = (e: KeyboardEvent) => {
    if (this.#standalone && (e.key === ' ' || e.key === 'Enter')) { e.preventDefault(); this.click(); }
  };
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // As it starts the group has read it already.
    if (this.hasUpdated && (changed.has('value') || changed.has('disabled')) && this.parentElement instanceof PmToggleGroup) this.parentElement.requestUpdate();
  }
  protected override updated() {
    this.setAttribute('aria-pressed', String(this.pressed));
    nameHost(this, this.label);
    if (this.disabled || this.groupDisabled) this.setAttribute('aria-disabled', 'true');
    else this.removeAttribute('aria-disabled');
  }
  override render() {
    const group = this.parentElement instanceof PmToggleGroup ? this.parentElement : undefined;
    return html`<span class="pm-toggle" part="base" data-size=${this.size ?? group?.size ?? nothing} data-variant=${this.variant ?? group?.variant ?? nothing}
      ?data-pressed=${this.pressed} ?data-disabled=${this.disabled || this.groupDisabled} ?data-readonly=${this.groupReadonly}><slot></slot></span>`;
  }
}

defineElement('pm-toggle-group', PmToggleGroup);
defineElement('pm-toggle', PmToggle);

declare global {
  interface HTMLElementTagNameMap {
    'pm-toggle-group': PmToggleGroup;
    'pm-toggle': PmToggle;
  }
}
