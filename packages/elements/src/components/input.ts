import { html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { defineElement } from '../base';
import { PmFormControl } from './form-control';
import inputCss from '../styles/input';
import { namedIcon } from '../named-icon';

/**
 * Single-line text field for text, email, numbers, passwords, search and more.
 * @tag pm-input
 * @slot end - Trailing adornment.
 * @slot start - Leading adornment (icon or text such as "https://").
 * @csspart control - The native input.
 * @csspart counter - Character counter (with `show-count`).
 * @fires pm-clear - The clear button was pressed.
 * @example <pm-input label="Email" type="email" name="email" required></pm-input>
 */
export class PmInput extends PmFormControl {
  static override styles = [...PmFormControl.styles, inputCss];
  static override componentName = 'input';
  static override properties: PropertyDeclarations = { iconStart: { attribute: 'icon-start', reflect: true }, iconEnd: { attribute: 'icon-end', reflect: true },
    type: {},
    placeholder: {},
    autocomplete: {},
    inputmode: {},
    pattern: {},
    minlength: { type: Number },
    maxlength: { type: Number },
    min: {},
    max: {},
    step: {},
    clearable: { type: Boolean },
    passwordToggle: { type: Boolean, attribute: 'password-toggle' },
    showCount: { type: Boolean, attribute: 'show-count' },
    _revealed: { state: true },
  };
  /** Registered icon name shown before the content (see `registerIcons`); a `start` slot overrides it. */
  declare iconStart?: string;
  /** Registered icon name shown after the content (see `registerIcons`); an `end` slot overrides it. */
  declare iconEnd?: string;
  /** Shows a clear (✕) button when there is a value. */
  declare clearable: boolean;
  /** For `type="password"`: a button to show/hide the password. */
  declare passwordToggle: boolean;
  /** Shows "n / maxlength" (or "n" without maxlength) under the input. */
  declare showCount: boolean;
  declare _revealed: boolean;
  declare type: string;
  declare placeholder?: string;
  declare autocomplete?: string;
  /** Virtual keyboard to show on touch devices (the HTML `inputmode`). */
  declare inputmode?: string;
  /** Regular expression the value must match. */
  declare pattern?: string;
  declare minlength?: number;
  declare maxlength?: number;
  declare min?: string;
  declare max?: string;
  declare step?: string;

  constructor() {
    super();
    this.type = 'text';
    this.clearable = false;
    this.passwordToggle = false;
    this.showCount = false;
    this._revealed = false;
  }

  #ro?: ResizeObserver;
  protected override firstUpdated(changed: PropertyValues<this>): void {
    super.firstUpdated(changed);
    if (typeof ResizeObserver === 'undefined') return;
    this.#ro = new ResizeObserver(() => this.#measure());
    this.#ro.observe(this.renderRoot.querySelector('.pm-input-group')!);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#ro?.disconnect(); }
  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    this.#measure();
  }
  /** Pad the input by the real width of adornments and action buttons. */
  #measure() {
    const g = this.renderRoot.querySelector<HTMLElement>('.pm-input-group');
    if (!g) return;
    const w = (sel: string) => g.querySelector<HTMLElement>(sel)?.offsetWidth ?? 0;
    const start = w('[data-slot="start"]');
    const endSlot = w('[data-slot="end"]');
    const actions = w('.pm-input-actions');
    if (start) g.style.setProperty('--_start', `${start}px`); else g.style.removeProperty('--_start');
    g.style.setProperty('--_end-slot', `${endSlot}px`);
    if (endSlot + actions) g.style.setProperty('--_end', `${endSlot + actions + (actions && !endSlot ? 4 : 0)}px`); else g.style.removeProperty('--_end');
  }

  #clear() {
    this.value = '';
    this.emit('pm-input', { value: '' });
    this.emit('pm-change', { value: '' });
    this.emit('pm-clear');
    this.control?.focus();
  }

  override render() {
    const hasStart = !!this.iconStart || !!this.querySelector('[slot="start"]');
    const hasEnd = !!this.iconEnd || !!this.querySelector('[slot="end"]');
    const editable = !this.disabled && !this.readonly;
    const showClear = this.clearable && editable && this.value.length > 0;
    const showToggle = this.passwordToggle && this.type === 'password' && !this.disabled;
    return this.field(html`<div class="pm-input-group">
      ${hasStart ? html`<span data-slot="start"><slot name="start">${namedIcon(this.iconStart)}</slot></span>` : nothing}
      <input
        data-control
        part="control"
        class="pm-input"
        id=${this.controlId}
        type=${this.type === 'password' && this._revealed ? 'text' : this.type}
        name=${ifDefined(this.name)}
        .value=${live(this.value)}
        placeholder=${ifDefined(this.placeholder)}
        autocomplete=${ifDefined(this.autocomplete as never)}
        inputmode=${ifDefined(this.inputmode as never)}
        pattern=${ifDefined(this.pattern)}
        minlength=${ifDefined(this.minlength)}
        maxlength=${ifDefined(this.maxlength)}
        min=${ifDefined(this.min)}
        max=${ifDefined(this.max)}
        step=${ifDefined(this.step)}
        data-size=${ifDefined(this.size)}
        ?required=${this.required}
        ?disabled=${this.disabled}
        ?readonly=${this.readonly}
        aria-invalid=${this.showInvalid ? 'true' : nothing}
        aria-describedby=${ifDefined([this.describedBy(), this.showCount ? `${this.controlId}-count` : ''].filter(Boolean).join(' ') || undefined)}
        ?data-custom-controls=${this.type === 'search' && this.clearable}
        @input=${this.onInput}
        @change=${this.onChange}
        @blur=${this.onBlur}
      />
      ${showClear || showToggle ? html`<span class="pm-input-actions">
        ${showClear ? html`<button type="button" class="pm-input-action" part="clear" aria-label="Clear" @click=${this.#clear}>
          <svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true"><path d="M7 7l10 10M17 7L7 17"/></svg></button>` : nothing}
        ${showToggle ? html`<button type="button" class="pm-input-action" part="password-toggle" aria-pressed=${this._revealed ? 'true' : 'false'}
            aria-label=${this._revealed ? 'Hide password' : 'Show password'} @click=${() => { this._revealed = !this._revealed; }}>
          ${this._revealed
            ? html`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l16 16M10.6 6A8.6 8.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.6 7.6A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5a8.7 8.7 0 0 0 4.4-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`
            : html`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>`}
        </button>` : nothing}
      </span>` : nothing}
      ${hasEnd ? html`<span data-slot="end"><slot name="end">${namedIcon(this.iconEnd)}</slot></span>` : nothing}
    </div>
    ${this.showCount ? html`<span class="pm-input-counter" part="counter" id=${`${this.controlId}-count`} ?data-over=${!!this.maxlength && this.value.length > this.maxlength}
      >${this.value.length}${this.maxlength ? ` / ${this.maxlength}` : ''}<span class="pm-visually-hidden"> characters</span></span>` : nothing}`);
  }
}

defineElement('pm-input', PmInput);
