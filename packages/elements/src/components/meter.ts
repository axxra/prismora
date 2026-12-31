import { endless } from '../attribute-properties';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { isSentence } from '../sentence';
import { slotState } from '../slot';
import meterCss from '../styles/meter';

/**
 * Meter: a measurement within a known range, such as storage used, a score or password strength. For the progress
 * of a task, use `<pm-progress>`.
 *
 * With `low`, `high` and `optimum` the bar is coloured like the native `<meter>`: green in the best region, amber
 * next to it, red furthest away. Without them it uses the `tone`. `segments` splits the bar into equal steps.
 * @tag pm-meter
 * @slot - Text under the bar (a hint or legend).
 * @csspart track - The whole bar.
 * @csspart fill - The filled part of the bar.
 * @example <pm-meter label="Storage" value="72" max="100" low="60" high="85" optimum="20" value-text="72 GB of 100 GB"></pm-meter>
 */
export class PmMeter extends PmElement {
  static override componentName = 'meter';
  static override styles = [...PmElement.styles, meterCss, css`:host { display: block; min-inline-size: 0; } slot[data-text] { display: block; }`];
  static override properties: PropertyDeclarations = {
    value: { type: Number, converter: endless }, min: { type: Number }, max: { type: Number }, low: { type: Number }, high: { type: Number }, optimum: { type: Number, converter: endless },
    label: {}, valueText: { attribute: 'value-text' }, size: { reflect: true }, segments: { type: Number }, hideValue: { type: Boolean, attribute: 'hide-value' },
  };
  declare value: number;
  declare min: number;
  declare max: number;
  /** Upper end of the low region. */
  declare low?: number | undefined;
  /** Lower end of the high region. */
  declare high?: number | undefined;
  /** The best value; decides which regions are good. */
  declare optimum?: number | undefined;
  declare label?: string | undefined;
  /** Text for the value, shown and announced (e.g. "72 GB of 100 GB", "Strong"). */
  declare valueText?: string | undefined;
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /** Split the bar into this many equal steps. */
  declare segments?: number | undefined;
  /** Hide the value text beside the label (it is still announced). */
  declare hideValue?: boolean | undefined;

  constructor() { super(); this.value = 0; this.min = 0; this.max = 100; }

  /** Same rule as the native meter: the region holding `optimum` is good, the next one ok, the furthest bad. */
  get level(): 'good' | 'ok' | 'bad' | undefined {
    if (this.low === undefined && this.high === undefined) return undefined;
    const low = this.low ?? this.min; const high = this.high ?? this.max; const opt = this.optimum ?? (this.min + this.max) / 2;
    const region = (v: number) => (v < low ? 0 : v > high ? 2 : 1);
    const d = Math.abs(region(this.value) - region(opt));
    return d === 0 ? 'good' : d === 1 ? 'ok' : 'bad';
  }

  override render() {
    const span = this.max - this.min || 1;
    const v = Math.min(Math.max(this.value, this.min), this.max);
    const pct = ((v - this.min) / span) * 100;
    const text = this.valueText ?? `${Math.round(pct)}%`;
    const under = slotState(this, () => !this.blind && isSentence(this));
    return html`<div class="pm-meter" part="base" data-size=${this.size ?? nothing} data-level=${this.level ?? nothing} ?data-segments=${!!this.segments}
      style=${`--_pct:${pct}%;${this.segments ? `--_n:${this.segments}` : ''}`}>
      ${this.label || !this.hideValue ? html`<div class="pm-meter-head"><span part="label">${this.label}</span>${this.hideValue ? nothing : html`<span class="pm-meter-value" part="value">${text}</span>`}</div>` : nothing}
      <div class="pm-meter-track" part="track" role="meter" aria-label=${this.label ?? translate(this, 'Meter')} aria-valuemin=${this.min} aria-valuemax=${this.max} aria-valuenow=${v} aria-valuetext=${text}>
        <div class="pm-meter-fill" part="fill"></div>
      </div>
      <slot ?data-text=${under.value} @slotchange=${under.changed}></slot>
    </div>`;
  }
}

defineElement('pm-meter', PmMeter);

declare global {
  interface HTMLElementTagNameMap {
    'pm-meter': PmMeter;
  }
}
