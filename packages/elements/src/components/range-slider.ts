import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { live } from 'lit/directives/live.js';
import { defineElement } from '../base';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import fieldCss from '../styles/field';
import rangeSliderCss from '../styles/range-slider';
import { elementLocale } from '../locale';

export interface PmRangeSliderEvents {
  'pm-input': { value: string; low: number; high: number };
  'pm-change': { value: string; low: number; high: number };
}

/**
 * Two-thumb range slider (price filters, time windows).
 *
 * Value is "low,high"; with `name` both numbers are submitted under that name. Thumbs never cross and keep `min-gap`
 * apart. Each thumb is a native range input (full keyboard support), labelled "Minimum …" / "Maximum …".
 * @tag pm-range-slider
 * @fires pm-input - While dragging.
 * @fires pm-change - When committed.
 * @example <pm-range-slider label="Price" min="0" max="500" value="100,350" step="10" show-value></pm-range-slider>
 */
export class PmRangeSlider extends PmFieldElement<PmRangeSliderEvents> {
  static override componentName = 'range-slider';
  static override styles = [...PmFieldElement.styles, fieldCss, rangeSliderCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = {
    value: { reflect: true }, name: { reflect: true }, label: {}, hint: {}, min: { type: Number }, max: { type: Number }, step: { type: Number },
    minGap: { type: Number, attribute: 'min-gap' }, showValue: { type: Boolean, attribute: 'show-value' }, disabled: { type: Boolean, reflect: true },
    unit: {}, error: {}, size: { reflect: true }, hideLabel: { type: Boolean, attribute: 'hide-label' },
  };
  /** "low,high". */
  declare value: string;
  /** Form field name: both numbers are submitted under it. */
  declare name?: string | undefined;
  /** Visible label (use `hide-label` to hide it visually). */
  declare label?: string | undefined;
  /** Help text under the slider, linked to it for screen readers. */
  declare hint?: string | undefined;
  /** Lowest value. */
  declare min: number;
  /** Highest value. */
  declare max: number;
  /** Distance between allowed values. */
  declare step: number;
  /** Smallest allowed distance between the thumbs. */
  declare minGap: number;
  /** Show the chosen range as text next to the label. */
  declare showValue: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Text after values in the output, e.g. "€" or " km". */
  declare unit?: string | undefined;
  /** Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  /** Thumb and track size. */
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /** Hide the label visually; it stays the accessible name. */
  declare hideLabel: boolean;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => false, missingMessage: '',
    anchor: () => this.renderRoot.querySelector<HTMLElement>('input'),
  });
  #id = 'rs';
  /** The value when first connected: `value` is reflected, so on a move the attribute is the current one. */
  #default?: string | undefined;
  constructor() { super(); this.value = ''; this.min = 0; this.max = 100; this.step = 1; this.minGap = 0; this.showValue = false; this.disabled = false; this.hideLabel = false; }

  get low() { return this.#pair()[0]; }
  get high() { return this.#pair()[1]; }
  #pair(): [number, number] {
    const [a, b] = this.value.split(',').map((x) => Number(x.trim()));
    const lo = Number.isFinite(a) ? a! : this.min;
    const hi = Number.isFinite(b) ? b! : this.max;
    return [Math.max(this.min, Math.min(lo, hi)), Math.min(this.max, Math.max(lo, hi))];
  }
  override connectedCallback() { super.connectedCallback(); this.#default ??= this.getAttribute('value') ?? ''; }
  formResetCallback() { this.value = this.#default ?? ''; this.resetDone(); }
  protected override restore(text: string) { this.value = text; }

  protected override syncFormValue() {
    const [lo, hi] = this.#pair();
    if (this.name) { const fd = new FormData(); fd.append(this.name, String(lo)); fd.append(this.name, String(hi)); this.setFormValue(fd, `${lo},${hi}`); }
    else this.setFormValue(`${lo},${hi}`, `${lo},${hi}`);
  }

  #on(which: 0 | 1, e: Event, commit: boolean) {
    let [lo, hi] = this.#pair();
    // A range input has no `readonly` of its own: the value is put back.
    if (this.readonly) { (e.target as HTMLInputElement).value = String(which === 0 ? lo : hi); return; }
    const v = Number((e.target as HTMLInputElement).value);
    // Each thumb stops at the other, where that one stands: both may have been moved before the script was here.
    const other = Number(this.renderRoot.querySelectorAll('input')[1 - which]?.value);
    if (Math.abs(other - (which === 0 ? hi : lo)) >= this.step) { if (which === 0) hi = other; else lo = other; }
    if (which === 0) lo = Math.min(v, hi - this.minGap); else hi = Math.max(v, lo + this.minGap);
    (e.target as HTMLInputElement).value = String(which === 0 ? lo : hi);
    const value = `${lo},${hi}`;
    if (value !== this.value) this.value = value;
    if (commit) this.field.touch();
    this.emit(commit ? 'pm-change' : 'pm-input', { value, low: lo, high: hi });
  }

  override render() {
    const [lo, hi] = this.#pair();
    const span = this.max - this.min || 1;
    const p = (n: number) => ((n - this.min) / span) * 100;
    const fmt = (n: number) => `${n.toLocaleString(elementLocale(this))}${this.unit ?? ''}`;
    const labelId = `${this.#id}-l`;
    const thumb = (which: 0 | 1) => html`<input type="range" class="pm-range-input" part=${which ? 'thumb-high' : 'thumb-low'} min=${this.min} max=${this.max} step=${this.step}
      .value=${live(String(which ? hi : lo))} ?disabled=${this.off}
      aria-label=${this.label ? translate(this, which ? 'Maximum {label}' : 'Minimum {label}', { label: this.label.toLowerCase() }) : translate(this, which ? 'Maximum' : 'Minimum')} aria-valuetext=${fmt(which ? hi : lo)}
      aria-describedby=${this.field.describedBy ?? nothing} aria-readonly=${this.readonly ? 'true' : nothing} aria-invalid=${this.field.invalid ? 'true' : nothing}
      style=${which === 0 && lo > this.max - span * 0.02 ? 'z-index: 3' : ''}
      @input=${(e: Event) => this.#on(which, e, false)} @change=${(e: Event) => this.#on(which, e, true)} />`;
    return html`<div class="pm-field" part="field" role="group" aria-labelledby=${this.label ? labelId : nothing}>
      ${this.label || this.showValue ? html`<div class="pm-range-head" ?hidden=${this.hideLabel && !this.showValue}>
        ${this.label ? html`<span id=${labelId} class=${this.hideLabel ? 'pm-visually-hidden' : 'pm-range-label'} part="label">${this.label}</span>` : nothing}
        ${this.showValue ? html`<output class="pm-range-value" aria-live="polite">${fmt(lo)} – ${fmt(hi)}</output>` : nothing}
      </div>` : nothing}
      <div class="pm-range" part="base" style=${`--_lo: ${p(lo)}%; --_hi: ${p(hi)}%`} ?data-disabled=${this.off} ?data-readonly=${this.readonly} data-size=${this.size ?? nothing}>
        <span class="pm-range-track" aria-hidden="true"><span class="pm-range-fill"></span></span>
        ${thumb(0)}${thumb(1)}
      </div>
      ${this.field.messages()}
    </div>`;
  }
}

defineElement('pm-range-slider', PmRangeSlider);

declare global {
  interface HTMLElementTagNameMap {
    'pm-range-slider': PmRangeSlider;
  }
}
