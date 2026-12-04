import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { live } from 'lit/directives/live.js';
import { PmElement, defineElement, nextId } from '../base';
import { FieldValidity } from '../field-validity';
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
export class PmRangeSlider extends PmElement<PmRangeSliderEvents> {
  static override componentName = 'range-slider';
  static formAssociated = true;
  static override styles = [...PmElement.styles, fieldCss, rangeSliderCss, css`:host { display: block; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = {
    value: { reflect: true }, name: { reflect: true }, label: {}, hint: {}, min: { type: Number }, max: { type: Number }, step: { type: Number },
    minGap: { type: Number, attribute: 'min-gap' }, showValue: { type: Boolean, attribute: 'show-value' }, disabled: { type: Boolean, reflect: true },
    unit: {}, error: {}, size: { reflect: true },
  };
  /** "low,high". */
  declare value: string;
  declare name?: string;
  declare label?: string;
  declare hint?: string;
  declare min: number;
  declare max: number;
  declare step: number;
  /** Smallest allowed distance between the thumbs. */
  declare minGap: number;
  declare showValue: boolean;
  declare disabled: boolean;
  /** Text after values in the output, e.g. "€" or " km". */
  declare unit?: string;
  /** Custom error message. Setting it marks the field invalid. */
  declare error?: string;
  /** Thumb and track size. */
  declare size?: 'sm' | 'md' | 'lg';
  #internals = this.attachInternals();
  #field = new FieldValidity(this, this.#internals, {
    hint: () => this.hint, error: () => this.error, missing: () => false, missingMessage: '',
    anchor: () => this.renderRoot.querySelector<HTMLElement>('input'),
  });
  #id = nextId('rs');
  #default = '';
  constructor() { super(); this.value = ''; this.min = 0; this.max = 100; this.step = 1; this.minGap = 0; this.showValue = false; this.disabled = false; }

  get low() { return this.#pair()[0]; }
  get high() { return this.#pair()[1]; }
  #pair(): [number, number] {
    const [a, b] = this.value.split(',').map((x) => Number(x.trim()));
    const lo = Number.isFinite(a) ? a! : this.min;
    const hi = Number.isFinite(b) ? b! : this.max;
    return [Math.max(this.min, Math.min(lo, hi)), Math.min(this.max, Math.max(lo, hi))];
  }
  override connectedCallback() { super.connectedCallback(); this.#default = this.getAttribute('value') ?? ''; }
  formResetCallback() { this.value = this.#default; }
  formStateRestoreCallback(v: string) { this.value = v; }
  formDisabledCallback(d: boolean) { this.disabled = d; }

  protected override updated() {
    const [lo, hi] = this.#pair();
    if (this.name) { const fd = new FormData(); fd.append(this.name, String(lo)); fd.append(this.name, String(hi)); this.#internals.setFormValue(fd, `${lo},${hi}`); }
    else this.#internals.setFormValue(`${lo},${hi}`);
  }

  #on(which: 0 | 1, e: Event, commit: boolean) {
    const v = Number((e.target as HTMLInputElement).value);
    let [lo, hi] = this.#pair();
    if (which === 0) lo = Math.min(v, hi - this.minGap); else hi = Math.max(v, lo + this.minGap);
    (e.target as HTMLInputElement).value = String(which === 0 ? lo : hi);
    const value = `${lo},${hi}`;
    if (value !== this.value) this.value = value;
    this.emit(commit ? 'pm-change' : 'pm-input', { value, low: lo, high: hi });
  }

  override render() {
    const [lo, hi] = this.#pair();
    const span = this.max - this.min || 1;
    const p = (n: number) => ((n - this.min) / span) * 100;
    const fmt = (n: number) => `${n.toLocaleString(elementLocale(this))}${this.unit ?? ''}`;
    const labelId = `${this.#id}-l`;
    const thumb = (which: 0 | 1) => html`<input type="range" class="pm-range-input" part=${which ? 'thumb-high' : 'thumb-low'} min=${this.min} max=${this.max} step=${this.step}
      .value=${live(String(which ? hi : lo))} ?disabled=${this.disabled}
      aria-label=${`${which ? 'Maximum' : 'Minimum'}${this.label ? ` ${this.label.toLowerCase()}` : ''}`} aria-valuetext=${fmt(which ? hi : lo)}
      aria-describedby=${this.#field.describedBy ?? nothing} aria-invalid=${this.#field.invalid ? 'true' : nothing}
      style=${which === 0 && lo > this.max - span * 0.02 ? 'z-index: 3' : ''}
      @input=${(e: Event) => this.#on(which, e, false)} @change=${(e: Event) => this.#on(which, e, true)} />`;
    return html`<div class="pm-field" part="field" role="group" aria-labelledby=${this.label ? labelId : nothing}>
      ${this.label || this.showValue ? html`<div class="pm-range-head">
        ${this.label ? html`<span id=${labelId} class="pm-range-label" part="label">${this.label}</span>` : nothing}
        ${this.showValue ? html`<output class="pm-range-value" aria-live="polite">${fmt(lo)} – ${fmt(hi)}</output>` : nothing}
      </div>` : nothing}
      <div class="pm-range" part="base" style=${`--_lo: ${p(lo)}%; --_hi: ${p(hi)}%`} ?data-disabled=${this.disabled} data-size=${this.size ?? nothing}>
        <span class="pm-range-track" aria-hidden="true"><span class="pm-range-fill"></span></span>
        ${thumb(0)}${thumb(1)}
      </div>
      ${this.#field.messages()}
    </div>`;
  }
}

defineElement('pm-range-slider', PmRangeSlider);

declare global {
  interface HTMLElementTagNameMap {
    'pm-range-slider': PmRangeSlider;
  }
}
