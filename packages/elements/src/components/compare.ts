import type { On } from '../listener';
import { endless } from '../attribute-properties';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { live } from 'lit/directives/live.js';
import { PmElement, defineElement } from '../base';
import compareCss from '../styles/compare';

export interface PmCompareEvents {
  'pm-input': { value: number };
  'pm-change': { value: number };
}

/**
 * Compare: two pictures in one frame with a handle to drag between them, for before and after, old and new.
 *
 * Put the first picture in the `before` slot and the second in `after`; give both the same size. Drag anywhere on
 * the picture, or use the arrow keys (the handle is a slider: Home and End jump to either side).
 * @tag pm-compare
 * @slot before - The first picture (shown from the start edge to the handle).
 * @slot after - The second picture.
 * @fires pm-input - While the handle moves. `detail.value` is 0 to 100.
 * @fires pm-change - The handle was released. `detail.value` is 0 to 100.
 * @csspart base - The frame.
 * @csspart handle - The round handle.
 * @cssprop --pm-compare-radius - Corner radius of the frame.
 * @example <pm-compare label="Before and after the redesign" before-label="Before" after-label="After"><img slot="before" src="before.jpg" alt="The old dashboard"><img slot="after" src="after.jpg" alt="The new dashboard"></pm-compare>
 */
export class PmCompare extends PmElement<PmCompareEvents> {
  static override componentName = 'compare';
  static override styles = [...PmElement.styles, compareCss, css`:host { display: block; } ::slotted(*) { display: block; inline-size: 100%; block-size: 100%; object-fit: cover; }`];
  static override properties: PropertyDeclarations = {
    value: { type: Number, converter: endless, reflect: true }, label: {}, step: { type: Number },
    beforeLabel: { attribute: 'before-label' }, afterLabel: { attribute: 'after-label' },
  };
  /** How much of the first picture is shown, 0 to 100 (default 50). */
  declare value: number;
  /** Accessible name of the slider, e.g. "Before and after". */
  declare label?: string | undefined;
  /** How far an arrow key moves the handle (default 5). */
  declare step: number;
  /** Text shown on the first picture. */
  declare beforeLabel?: string | undefined;
  /** Text shown on the second picture. */
  declare afterLabel?: string | undefined;

  constructor() {
    super();
    this.value = 50; this.step = 5;
  }

  #set(e: On<HTMLInputElement>, done: boolean) {
    this.value = Number(e.currentTarget.value);
    this.emit(done ? 'pm-change' : 'pm-input', { value: this.value });
  }

  override render() {
    const value = Math.min(100, Math.max(0, Number(this.value) || 0));
    return html`<div class="pm-compare" part="base" style=${`--_pos:${value}`}>
      <div class="pm-compare-layer pm-compare-after"><slot name="after"></slot></div>
      <div class="pm-compare-layer pm-compare-before"><slot name="before"></slot></div>
      ${this.beforeLabel ? html`<span class="pm-compare-tag" data-side="before" aria-hidden="true">${this.beforeLabel}</span>` : nothing}
      ${this.afterLabel ? html`<span class="pm-compare-tag" data-side="after" aria-hidden="true">${this.afterLabel}</span>` : nothing}
      <div class="pm-compare-line"><span class="pm-compare-handle" part="handle">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 7-5 5 5 5M15 7l5 5-5 5" /></svg>
      </span></div>
      <input class="pm-compare-range" type="range" min="0" max="100" step=${this.step} .value=${live(String(value))}
        aria-label=${this.label ?? translate(this, 'Compare')} aria-valuetext=${translate(this, '{value}% {label}', { value: Math.round(value), label: this.beforeLabel ?? translate(this, 'before') })}
        @input=${(e: On<HTMLInputElement>) => this.#set(e, false)} @change=${(e: On<HTMLInputElement>) => this.#set(e, true)} />
    </div>`;
  }
}

defineElement('pm-compare', PmCompare);

declare global {
  interface HTMLElementTagNameMap {
    'pm-compare': PmCompare;
  }
}
