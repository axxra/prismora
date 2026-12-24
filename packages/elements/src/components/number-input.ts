import { msg as translate } from '../messages';
import { enterSubmits } from '../enter-submit';
import { css, html, isServer, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineElement } from '../base';
import inputCss from '../styles/input';
import numberCss from '../styles/number-input';
import { PmFormControl } from './form-control';
import { lineIcon } from '../named-icon';
import { stepValue } from '../number-step';
import { MINUS, PLUS } from '../shapes';

/**
 * Number input with − / + steppers. Arrow keys step, Page Up/Down step ×10; min/max/step are validated natively.
 * @tag pm-number-input
 * @csspart control - The native input.
 * @example <pm-number-input label="Seats" value="3" min="1" max="50"></pm-number-input>
 */
export class PmNumberInput extends PmFormControl {
  static override componentName = 'number-input';
  static override styles = [...PmFormControl.styles, inputCss, numberCss, css``];
  static override properties: PropertyDeclarations = { valueAsNumber: { attribute: false, noAccessor: true, state: true }, decreaseLabel: { attribute: 'decrease-label' }, increaseLabel: { attribute: 'increase-label' },
    min: { type: Number }, max: { type: Number }, step: { type: Number, converter: (s: string | null) => s === 'any' ? s : Number(s ?? 1) }, placeholder: {}, hideButtons: { type: Boolean, attribute: 'hide-buttons' },
  };
  declare min?: number | undefined;
  /** Name of the minus button (default "Decrease"), for another language. */
  declare decreaseLabel?: string | undefined;
  /** Name of the plus button (default "Increase"). */
  declare increaseLabel?: string | undefined;
  declare max?: number | undefined;
  /** Increment between allowed values, counted from `min` (else 0). Use `any` for arbitrary decimal precision. Without `min`, a value that the app gave is allowed as it is. */
  declare step: number | 'any';
  declare placeholder?: string | undefined;
  /** Hide the − / + buttons. */
  declare hideButtons: boolean;
  constructor() { super();
    enterSubmits(this, () => this.internals.form, this.onDone); this.step = 1; this.hideButtons = false; }

  /** The value in a server's markup is a default to the browser, which would count the steps of what is typed next from it. */
  protected override firstUpdated() { this.control?.removeAttribute('value'); }

  /** The value as a number, `NaN` while the field is empty. Set it to write the value. */
  get valueAsNumber(): number { return this.value === '' ? Number.NaN : Number(this.value); }
  set valueAsNumber(n: number) { this.value = Number.isFinite(n) ? String(n) : ''; }

  /**
   * Step by `n` steps (negative steps down), as a native number field's `stepUp(n)` / `stepDown(n)`: counted from
   * `min` (else 0) in exact decimals, kept inside min/max on a step, and a value that is off the steps goes to the
   * next one first. An empty field counts from 0.
   */
  stepBy(n: number) {
    if (this.off || this.readonly) return;
    const next = stepValue(this.value, n, { step: this.step === 'any' ? 1 : this.step, min: this.min, max: this.max });
    if (next === undefined || next === this.value) return;
    this.value = next;
    this.emit('pm-input', { value: this.value });
    this.emit('pm-change', { value: this.value });
  }

  #onKey(e: KeyboardEvent) {
    if (e.key === 'PageUp' || e.key === 'PageDown') { e.preventDefault(); this.stepBy(e.key === 'PageUp' ? 10 : -10); }
    else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); this.stepBy(e.key === 'ArrowUp' ? 1 : -1); }
  }

  override render() {
    const n = this.valueAsNumber;
    const atMin = this.min !== undefined && Number.isFinite(n) && n <= this.min;
    const atMax = this.max !== undefined && Number.isFinite(n) && n >= this.max;
    const off = this.off || this.readonly;
    return this.field(html`<div class="pm-number" data-size=${this.size ?? nothing}>
      ${this.hideButtons ? nothing : html`<button type="button" class="pm-number-step" data-dir="down" tabindex="-1" aria-label=${this.decreaseLabel ?? translate(this, 'Decrease')}
        ?disabled=${off || atMin} @click=${() => this.stepBy(-1)}>${lineIcon(MINUS)}</button>`}
      <input data-control part="control" class="pm-input" data-custom-controls id=${this.controlId} type="number"
        value=${isServer ? this.value : nothing}
        name=${ifDefined(this.name)} min=${ifDefined(this.min)} max=${ifDefined(this.max)} step=${this.step}
        placeholder=${ifDefined(this.placeholder)} inputmode=${(this.min ?? -1) >= 0 ? 'decimal' : nothing} data-size=${ifDefined(this.size)}
        style=${this.hideButtons ? 'padding-inline: var(--_px); text-align: start' : ''}
        ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly}
        aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(this.describedBy())}
        @keydown=${this.#onKey} @input=${this.onInput} @change=${this.onDone} @blur=${this.onBlur} />
      ${this.hideButtons ? nothing : html`<button type="button" class="pm-number-step" data-dir="up" tabindex="-1" aria-label=${this.increaseLabel ?? translate(this, 'Increase')}
        ?disabled=${off || atMax} @click=${() => this.stepBy(1)}>${lineIcon(PLUS)}</button>`}
    </div>`, this.value);
  }
}

defineElement('pm-number-input', PmNumberInput);

declare global {
  interface HTMLElementTagNameMap {
    'pm-number-input': PmNumberInput;
  }
}
