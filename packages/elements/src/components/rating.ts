import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { defineElement } from '../base';
import { FieldValidity } from '../field-validity';
import { PmFieldElement } from './field-element';
import fieldCss from '../styles/field';
import ratingCss from '../styles/rating';

const STAR = html`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true"><path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.3-4.1 5.9-.8z"/></svg>`;

export interface PmRatingEvents { 'pm-change': { value: number } }

/**
 * Star rating. Radio-group keyboard behaviour; form-associated; `readonly` for display.
 * @tag pm-rating
 * @fires pm-change - Value changed.
 * @csspart star - One star.
 * @example <pm-rating label="Rate this product" value="4"></pm-rating>
 */
export class PmRating extends PmFieldElement<PmRatingEvents> {
  static override componentName = 'rating';
  static override styles = [...PmFieldElement.styles, fieldCss, ratingCss, css`:host { display: inline-flex; vertical-align: middle; } .pm-field { justify-items: start; }`];
  static override properties: PropertyDeclarations = {
    value: { type: Number, reflect: true }, max: { type: Number }, name: { reflect: true }, label: {}, size: { reflect: true },
    readonly: { type: Boolean, reflect: true }, disabled: { type: Boolean, reflect: true }, clearable: { type: Boolean }, _hover: { state: true },
    hint: {}, error: {}, required: { type: Boolean, reflect: true },
  };
  /** Number of stars chosen (0 = none). */
  declare value: number;
  /** Number of stars shown. */
  declare max: number;
  /** Form field name: the value is submitted under it. */
  declare name?: string | undefined;
  /** Accessible name of the stars (not shown on screen). */
  declare label: string;
  /** Star size. */
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /** Show the rating as a picture (not a control); the value is still submitted. */
  declare readonly: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Choosing the current value again clears it. */
  declare clearable: boolean;
  /** Help text under the field, linked to it for screen readers. */
  declare hint?: string | undefined;
  /** Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  /** The form cannot be submitted until a value is chosen. */
  declare required: boolean;
  declare _hover: number;
  protected override readonly field = new FieldValidity(this, this.internals, {
    hint: () => this.hint, error: () => this.error, missing: () => this.required && !this.value && !this.off && !this.readonly,
    missingMessage: () => translate(this, 'Please choose a rating.'), anchor: () => this.renderRoot.querySelector<HTMLElement>('[tabindex="0"]'),
  });
  /** The value when first connected: `value` is reflected, so on a move the attribute is the current one. */
  #default?: number | undefined;
  constructor() { super(); this.value = 0; this.max = 5; this.label = 'Rating'; this.readonly = false; this.disabled = false; this.clearable = false; this.required = false; this._hover = 0; }

  override connectedCallback() { super.connectedCallback(); this.#default ??= Number(this.getAttribute('value') ?? 0); }
  formResetCallback() { this.value = this.#default ?? 0; this.resetDone(); }
  protected override restore(text: string) { this.value = Number(text); }
  /** The value as it was set last. The `max` that goes with it may come later (with the data): the stars that are on are worked out from this each time. */
  #given = 0;
  #fitting = false;
  override requestUpdate(...args: Parameters<PmFieldElement['requestUpdate']>): void {
    if (args[0] === 'value' && #given in this && !this.#fitting) this.#given = this.value;
    super.requestUpdate(...args);
  }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    this.#fitting = true;
    [this.value, this.max] = this.#fit();
    this.#fitting = false;
  }
  /** `value` and `max` as the stars can show them. */
  #fit(): [number, number] {
    const max = Number.isFinite(this.max) ? Math.min(100, Math.max(1, Math.floor(this.max))) : 5;
    return [Number.isFinite(this.#given) ? Math.min(max, Math.max(0, this.#given)) : 0, max];
  }
  protected override syncFormValue() { const [value] = this.#fit(); this.setFormValue(value ? String(value) : null, String(value)); }

  #set(v: number, focus = false) {
    if (this.readonly || this.off) return;
    const next = this.clearable && v === this.value ? 0 : Math.max(0, Math.min(this.max, v));
    if (next !== this.value) { this.value = next; this.field.touch(); this.emit('pm-change', { value: next }); }
    if (focus) this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('[tabindex="0"]')?.focus());
  }

  #onKey(e: KeyboardEvent) {
    const rtl = getComputedStyle(this).direction === 'rtl';
    const d = { ArrowRight: rtl ? -1 : 1, ArrowUp: 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: -1 }[e.key];
    if (d) { e.preventDefault(); this.#set(Math.max(1, Math.round(this.value) + d), true); }
    else if (e.key === 'Home') { e.preventDefault(); this.#set(1, true); }
    else if (e.key === 'End') { e.preventDefault(); this.#set(this.max, true); }
  }

  override render() {
    const [label] = this.named(this.label, 'Rating');
    const shown = this._hover || Math.round(this.value);
    if (this.readonly) {
      return html`<span class="pm-rating" part="base" data-readonly data-size=${this.size ?? nothing} role="img" aria-label=${translate(this, '{label}: {value} out of {max}', { label, value: this.value, max: this.max })}>
        ${Array.from({ length: this.max }, (_, i) => html`<span class="pm-rating-star" ?data-on=${i < shown}>${STAR}</span>`)}</span>`;
    }
    const focusIndex = Math.max(0, Math.round(this.value) - 1);
    const group = html`<div class="pm-rating" part="base" role="radiogroup" aria-label=${label} data-size=${this.size ?? nothing}
        aria-required=${this.required ? 'true' : nothing} aria-invalid=${this.field.invalid ? 'true' : nothing}
        aria-describedby=${this.field.describedBy ?? nothing}
        aria-disabled=${this.off ? 'true' : nothing} @keydown=${this.#onKey} @pointerleave=${() => (this._hover = 0)}>
      ${Array.from({ length: this.max }, (_, i) => html`<button type="button" class="pm-rating-star" part="star" role="radio"
        aria-checked=${i + 1 === Math.round(this.value) ? 'true' : 'false'} aria-label=${i ? translate(this, '{n} stars', { n: i + 1 }) : translate(this, '1 star')} tabindex=${i === focusIndex ? 0 : -1}
        ?data-on=${i < shown} ?disabled=${this.off} @pointerenter=${() => (this._hover = i + 1)} @click=${() => this.#set(i + 1, true)}>${STAR}</button>`)}
    </div>`;
    // The field is there also without a message: the star that has the focus stays when one comes or goes.
    return html`<div class="pm-field" part="field">${group}${this.field.messages()}</div>`;
  }
}

defineElement('pm-rating', PmRating);

declare global {
  interface HTMLElementTagNameMap {
    'pm-rating': PmRating;
  }
}
