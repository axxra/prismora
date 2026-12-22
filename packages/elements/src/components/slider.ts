import utilityCss from '../styles/utilities';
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
 * @example <pm-slider label="Volume" min="0" max="100" value="40" show-value unit="%"></pm-slider>
 * <pm-slider label="Size" min="0" max="4" marks='[{"value":0,"label":"XS"},{"value":1,"label":"S"},{"value":2,"label":"M"},{"value":3,"label":"L"},{"value":4,"label":"XL"}]'></pm-slider>
 */
export class PmSlider extends PmFormControl {
  static override styles = [...PmFormControl.styles, utilityCss, sliderCss, css`
    .wrap { display: grid; gap: var(--pm-space-1); flex: 1; min-inline-size: 0; }
    .marks { position: relative; block-size: 1.25rem; margin-inline: calc(var(--pm-slider-thumb, 1.1rem) / 2); font-size: var(--pm-font-size-xs); color: var(--pm-color-fg-muted); }
    .mark { position: absolute; inset-inline-start: var(--_at); translate: -50% 0; padding: 0 var(--pm-space-0-5); border: 0; background: none; color: inherit; font: inherit; white-space: nowrap; cursor: pointer; }
    :host(:dir(rtl)) .mark { translate: 50% 0; }
    .mark::before { content: ""; position: absolute; inset-block-start: -0.35rem; inset-inline-start: 50%; inline-size: 1px; block-size: 0.3rem; background: currentColor; opacity: 0.6; }
    .mark::after { content: ""; position: absolute; inset: min(-0.25rem, (1.25rem - var(--pm-touch-min-sm, 24px)) / 2) -0.25rem; }
    .mark[data-on] { color: var(--pm-color-fg); font-weight: var(--pm-font-weight-semibold); }
    .mark:focus-visible { outline: var(--pm-ring); border-radius: var(--pm-radius-chip); }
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

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    const min = Number.isFinite(this.min) ? this.min : 0;
    const max = Math.max(min, Number.isFinite(this.max) ? this.max : 100);
    const value = this.value ? Number(this.value) : min;
    const clamped = Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
    const step = this.step > 0 && Number.isFinite(this.step) ? this.step : 1;
    const units = Math.min(Math.floor((max - min) / step + 1e-10), Math.round((clamped - min) / step));
    this.value = String(Number((min + step * units).toPrecision(14)));
    if (typeof this.marks === 'string') { try { this.marks = JSON.parse(this.marks); } catch { this.marks = []; } }
  }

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
    const v = Number(this.value || this.min);
    const span = this.max - this.min || 1;
    const pct = ((v - this.min) / span) * 100;
    const marks = (Array.isArray(this.marks) ? this.marks : []).map((m) => (typeof m === 'number' ? { value: m, label: undefined } : m));
    const listId = marks.length ? `${this.controlId}-marks` : undefined;
    const labelOf = (m: { value: number; label?: string | undefined }) => m.label ?? this.#fmt(m.value);
    const named = marks.find((m) => m.value === v && m.label);
    return this.field(html`<div style="display:flex;align-items:center;gap:var(--pm-space-3)">
      <div class="wrap">
        <input data-control part="control" type="range" class="pm-slider" id=${this.controlId}
          name=${ifDefined(this.name)} min=${this.min} max=${this.max} step=${this.step} list=${ifDefined(listId)}
          .value=${live(String(v))} style=${`--pm-value:${pct}%`} data-size=${ifDefined(this.size)}
          aria-valuetext=${named ? named.label! : this.#fmt(v)}
          ?disabled=${this.off} aria-describedby=${ifDefined(this.describedBy())} aria-readonly=${this.readonly ? 'true' : nothing}
          @input=${this.onInput} @change=${() => this.onChange()} />
        ${marks.length ? html`<datalist id=${listId!}>${marks.map((m) => html`<option value=${m.value} label=${labelOf(m)}></option>`)}</datalist>
          <div class="marks" part="marks" aria-hidden="true">${marks.map((m) => html`<button type="button" tabindex="-1" class="mark" ?data-on=${m.value === v} ?disabled=${this.off}
            style=${`--_at:${((m.value - this.min) / span) * 100}%`} @click=${() => this.#set(m.value)}>${labelOf(m)}</button>`)}</div>` : nothing}
      </div>
      ${this.showValue ? html`<output for=${this.controlId} class="pm-text-sm" style="min-inline-size:3ch;text-align:end;font-variant-numeric:tabular-nums">${named ? named.label : this.#fmt(v)}</output>` : nothing}
    </div>`);
  }
}

defineElement('pm-slider', PmSlider);

declare global {
  interface HTMLElementTagNameMap {
    'pm-slider': PmSlider;
  }
}
