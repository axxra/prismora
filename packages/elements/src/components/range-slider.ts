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
 * @csspart thumb-low - The native slider of the lower value.
 * @csspart thumb-high - The native slider of the higher value.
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
  /** Both ends. One that is left out (`value="10,"`, or no value) is the end of the track. */
  #pair(): [number, number] {
    const [a, b] = this.value.split(',').map((x) => (x.trim() && Number.isFinite(Number(x)) ? Number(x) : undefined));
    const lo = a ?? this.min;
    const hi = b ?? this.max;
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

  #on(which: 0 | 1, commit: boolean) {
    const thumbs = this.renderRoot.querySelectorAll('input');
    const thumb = thumbs[which];
    if (!thumb) return;
    let [lo, hi] = this.#pair();
    // A range input has no `readonly` of its own: the value is put back.
    if (this.readonly) { thumb.value = String(which === 0 ? lo : hi); return; }
    const v = Number(thumb.value);
    // Each thumb stops at the other, where that one stands: both may have been moved before the script was here.
    const other = Number(thumbs[1 - which]?.value);
    if (Math.abs(other - (which === 0 ? hi : lo)) >= this.step) { if (which === 0) hi = other; else lo = other; }
    // Without the tail of a sum in floating point (0.3 - 0.1).
    // An end of the track counts more than the gap: the app can have set two values that are closer to it.
    if (which === 0) lo = Math.max(this.min, Math.min(v, Number((hi - this.minGap).toPrecision(14)))); else hi = Math.min(this.max, Math.max(v, Number((lo + this.minGap).toPrecision(14))));
    thumb.value = String(which === 0 ? lo : hi);
    const value = `${lo},${hi}`;
    if (value !== this.value) this.value = value;
    if (commit) this.field.touch();
    this.emit(commit ? 'pm-change' : 'pm-input', { value, low: lo, high: hi });
  }
  /** The press began on the track. Safari has a click on the track too when a thumb is dragged and let go beside itself. */
  #pressed = false;
  /** A press on the track moves the nearer thumb there: nobody has to drag one. */
  #press(e: MouseEvent) {
    const track = this.renderRoot.querySelector('.pm-range');
    if (!track || !this.#pressed || this.off || this.readonly || e.target instanceof HTMLInputElement) return;
    const { left, right, width } = track.getBoundingClientRect();
    const { direction, paddingLeft } = getComputedStyle(track);
    // The middle of a thumb stays half its width inside both ends of the track, as far as the track's padding goes.
    const edge = parseFloat(paddingLeft);
    const at = this.min + ((direction === 'rtl' ? right - e.clientX : e.clientX - left) - edge) / (width - 2 * edge || 1) * (this.max - this.min);
    const [lo, hi] = this.#pair();
    // Where both stand at one place, the one that can go there.
    const which = Math.abs(at - lo) < Math.abs(at - hi) || (lo === hi && at < lo) ? 0 : 1;
    const thumb = this.renderRoot.querySelectorAll('input')[which];
    if (!thumb) return;
    thumb.focus();
    const before = thumb.value;
    // As far as the other thumb lets it: a press that moves nothing is no change.
    thumb.value = String(which ? Math.max(at, lo + this.minGap) : Math.min(at, hi - this.minGap));
    if (thumb.value === before) return;
    this.#on(which, false);
    this.#on(which, true);
  }

  override render() {
    const [lo, hi] = this.#pair();
    const span = this.max - this.min || 1;
    const p = (n: number) => ((n - this.min) / span) * 100;
    const fmt = (n: number) => `${n.toLocaleString(elementLocale(this))}${this.unit ?? ''}`;
    const labelId = `${this.#id}-l`;
    const [label, own] = this.named(this.label);
    const thumb = (which: 0 | 1) => html`<input type="range" class="pm-range-input" part=${which ? 'thumb-high' : 'thumb-low'} min=${this.min} max=${this.max} step=${this.step}
      .value=${live(String(which ? hi : lo))} ?disabled=${this.off}
      aria-label=${label ? translate(this, which ? 'Maximum {label}' : 'Minimum {label}', { label: label.toLowerCase() }) : translate(this, which ? 'Maximum' : 'Minimum')} aria-valuetext=${fmt(which ? hi : lo)}
      aria-describedby=${this.field.describedBy ?? nothing} aria-readonly=${this.readonly ? 'true' : nothing} aria-invalid=${this.field.invalid ? 'true' : nothing}
      style=${which === 0 && lo > this.max - span * 0.02 ? 'z-index: 3' : ''}
      @input=${() => this.#on(which, false)} @change=${() => this.#on(which, true)} />`;
    const drawn = own && !this.hideLabel;
    return html`<div class="pm-field" part="field" role="group" aria-labelledby=${label ? labelId : nothing}>
      ${label || this.showValue ? html`<div class="pm-range-head" ?hidden=${!drawn && !this.showValue}>
        ${label ? html`<span id=${labelId} class=${drawn ? 'pm-range-label' : 'pm-visually-hidden'} part="label">${label}</span>` : nothing}
        ${this.showValue ? html`<output class="pm-range-value" aria-live="off">${fmt(lo)} – ${fmt(hi)}</output>` : nothing}
      </div>` : nothing}
      <div class="pm-range" part="base" @pointerdown=${(e: Event) => { this.#pressed = !(e.target instanceof HTMLInputElement); }} @click=${this.#press} style=${`--_lo: ${p(lo)}%; --_hi: ${p(hi)}%`} ?data-disabled=${this.off} ?data-readonly=${this.readonly} data-size=${this.size ?? nothing}>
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
