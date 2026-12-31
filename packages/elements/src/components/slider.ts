import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { defineElement } from '../base';
import { PmFormControl } from './form-control';
import sliderCss from '../styles/slider';
import { elementLocale } from '../locale';

/**
 * Range slider. `marks` adds labelled ticks (clickable, and snapped to by the native control); `unit` and `locale`
 * format the shown value and what screen readers hear (`aria-valuetext`).
 * @tag pm-slider
 * @csspart marks - The row of marks under the track.
 * @example <pm-slider label="Volume" min="0" max="100" value="40" show-value unit="%"></pm-slider>
 * <pm-slider label="Size" min="0" max="4" marks='[{"value":0,"label":"XS"},{"value":1,"label":"S"},{"value":2,"label":"M"},{"value":3,"label":"L"},{"value":4,"label":"XL"}]'></pm-slider>
 */
export class PmSlider extends PmFormControl {
  // The value stands beside the track, and the marks under the track alone.
  static override styles = [...PmFormControl.styles, sliderCss, css`
    .wrap { display: grid; grid-template-columns: minmax(0, 1fr) fit-content(50%); row-gap: var(--pm-space-1); align-items: center; min-inline-size: 0; }
    .pm-slider-value { grid-area: 1 / 2; max-inline-size: none; margin-inline-start: var(--pm-space-3); }
    .pm-slider-marks { grid-area: 2 / 1; }
  `];
  static override componentName = 'slider';
  static override properties: PropertyDeclarations = {
    min: { type: Number }, max: { type: Number }, step: { type: Number }, showValue: { type: Boolean, attribute: 'show-value' },
    marks: { type: Array }, unit: {}, locale: {},
  };
  /** Ticks: numbers or `{ value, label }`. */
  declare marks?: (number | { value: number; label?: string })[];
  /** Unit after the value, e.g. "%", "px", "kg". */
  declare unit?: string | undefined;
  /** Locale for number formatting. */
  declare locale?: string | undefined;
  declare min: number;
  declare max: number;
  declare step: number;
  declare showValue: boolean;

  constructor() {
    super();
    this.min = 0;
    this.max = 100;
    this.step = 1;
    this.showValue = false;
  }

  /** The value as it was set last. The `max` or `step` that goes with it may come later (with the data): what the track shows is worked out from this each time. */
  #given = '';
  #fitting = false;
  override requestUpdate(...args: Parameters<PmFormControl['requestUpdate']>): void {
    if (args[0] === 'value' && #given in this && !this.#fitting) this.#given = this.value;
    super.requestUpdate(...args);
  }
  /** `min`, `max` and `step` as the track can use them. */
  get #limits() {
    const { min, max, step } = this;
    return { min, max: Math.max(min, max), step: step > 0 ? step : 1 };
  }
  /** The value the track can hold: inside `min` and `max`, on a step. */
  #fit(): string {
    const { min, max, step } = this.#limits;
    const value = this.#given ? Number(this.#given) : min;
    const clamped = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
    const units = Math.min(Math.floor((max - min) / step + 1e-10), Math.round((clamped - min) / step));
    return String(Number((min + step * units).toPrecision(14)));
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    this.#fitting = true;
    this.value = this.#fit();
    this.#fitting = false;
  }

  // A script can set the value before the `max` that goes with it: `value` is fitted when both are there, as it draws.
  protected override syncFormValue() { const value = this.#fit(); this.setFormValue(value, value); }
  /** A range is never wrong in itself, so there is nothing to draw before its check. */
  protected override syncValidity() { super.syncValidity(); }

  #fmt(v: number) {
    const n = new Intl.NumberFormat(elementLocale(this, this.locale)).format(v);
    return this.unit ? (this.unit === '%' ? `${n}%` : `${n} ${this.unit}`) : n;
  }
  #set(v: number) {
    if (this.readonly) return;
    this.value = String(v);
    this.onChange();
    this.control?.focus();
  }

  override render() {
    const { min, max, step } = this.#limits;
    const v = Number(this.value || min);
    const span = max - min || 1;
    const pct = ((v - min) / span) * 100;
    const marks = (this.marks ?? []).map((m) => (typeof m === 'number' ? { value: m, label: undefined } : m));
    const listId = marks.length ? `${this.controlId}-marks` : undefined;
    const labelOf = (m: { value: number; label?: string | undefined }) => m.label ?? this.#fmt(m.value);
    const said = marks.find((m) => m.value === v && m.label)?.label ?? this.#fmt(v);
    return this.field(html`<div class="wrap">
        <input data-control part="control" type="range" class="pm-slider" id=${this.controlId}
          name=${ifDefined(this.name)} min=${min} max=${max} step=${step} list=${ifDefined(listId)}
          .value=${live(String(v))} style=${`--pm-value:${pct}%`} data-size=${ifDefined(this.size)}
          aria-valuetext=${said}
          ?disabled=${this.off} aria-describedby=${ifDefined(this.describedBy())} aria-readonly=${this.readonly ? 'true' : nothing}
          @input=${this.onInput} @change=${() => this.onChange()} />
        ${listId ? html`<datalist id=${listId}>${marks.map((m) => html`<option value=${m.value} label=${labelOf(m)}></option>`)}</datalist>
          <div class="pm-slider-marks" part="marks" aria-hidden="true" style=${`--_n:${marks.length}`} data-size=${ifDefined(this.size)} ?data-readonly=${this.readonly}>${marks.map((m) => html`<button type="button" tabindex="-1" class="mark pm-slider-mark" ?data-on=${m.value === v} ?disabled=${this.off}
            style=${`--_at:${(m.value - min) / span}`} @click=${() => this.#set(m.value)}>${labelOf(m)}</button>`)}</div>` : nothing}
      ${this.showValue ? html`<output for=${this.controlId} class="pm-slider-value" aria-live="off">${said}</output>` : nothing}
    </div>`);
  }
}

defineElement('pm-slider', PmSlider);

declare global {
  interface HTMLElementTagNameMap {
    'pm-slider': PmSlider;
  }
}
