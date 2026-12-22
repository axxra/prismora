import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineElement } from '../base';
import inputCss from '../styles/input';
import pinCss from '../styles/pin-input';
import { PmFormControl, type PmFormControlEvents } from './form-control';

export interface PmPinInputEvents extends PmFormControlEvents { 'pm-complete': { value: string } }

/**
 * PIN / one-time code input: one box per character, paste-aware, autofills SMS codes (`autocomplete="one-time-code"`).
 * @tag pm-pin-input
 * @fires pm-complete - Every box is filled.
 * @example <pm-pin-input label="Verification code" length="6"></pm-pin-input>
 */
export class PmPinInput extends PmFormControl<PmPinInputEvents> {
  static override componentName = 'pin-input';
  static override styles = [...PmFormControl.styles, inputCss, pinCss, css``];
  static override properties: PropertyDeclarations = {
    length: { type: Number }, type: {}, mask: { type: Boolean }, separator: { type: Number }, separatorText: { attribute: 'separator-text' },
  };
  /** Number of characters. */
  declare length: number;
  /** `numeric` (default) or `alphanumeric`. */
  declare type: 'numeric' | 'alphanumeric';
  /** Hide characters like a password. */
  declare mask: boolean;
  /** Visual separator between groups of this many boxes (e.g. 3 → "123-456"). Only where it splits the boxes into
   * equal groups: 3 on a four-box code would leave one box alone, so it draws none. */
  declare separator?: number | undefined;
  /** What is drawn between the groups `separator` makes: `–` unless set (`/`, `·`, a space…). Empty: a gap and no mark. */
  declare separatorText: string;
  constructor() { super(); this.length = 6; this.type = 'numeric'; this.mask = false; this.separatorText = '–'; }

  #cells(): HTMLInputElement[] { return [...this.renderRoot.querySelectorAll<HTMLInputElement>('.pm-pin-cell')]; }
  #allowed(ch: string) { return this.type === 'numeric' ? /^\d$/.test(ch) : /^[a-z0-9]$/i.test(ch); }

  protected override syncValidity() {
    const first = this.#cells()[0];
    if (!first) return;
    if (this.error) this.internals.setValidity({ customError: true }, this.error, first);
    else if (this.required && this.value.length < this.length) this.internals.setValidity({ valueMissing: true }, translate(this, 'Enter all {n} characters.', { n: this.length }), first);
    else this.internals.setValidity({});
  }

  #setFrom(chars: string[], focusIndex?: number) {
    const value = chars.join('').slice(0, this.length);
    const changed = value !== this.value;
    this.value = value;
    if (changed) this.emit('pm-input', { value });
    if (focusIndex !== undefined) this.updateComplete.then(() => this.#cells()[Math.min(focusIndex, this.length - 1)]?.focus());
    if (changed && value.length === this.length) {
      this.emit('pm-change', { value });
      this.emit('pm-complete', { value });
    }
  }

  #onInput(i: number, e: InputEvent) {
    const input = e.target as HTMLInputElement;
    const typed = [...input.value].filter((c) => this.#allowed(c));
    const chars = [...this.value];
    if (!typed.length) { input.value = chars[i] ?? ''; return; }
    // Typing (or autofill) can deliver several characters at once: spread them forward.
    typed.forEach((c, k) => { chars[i + k] = this.type === 'alphanumeric' ? c.toUpperCase() : c; });
    const compact = chars.slice(0, this.length).map((c) => c ?? '');
    this.#setFrom(compact, i + typed.length);
  }

  #onKey(i: number, e: KeyboardEvent) {
    if (this.off || (this.readonly && (e.key === 'Backspace' || e.key === 'Delete'))) return;
    const chars = [...this.value];
    const rtl = getComputedStyle(this).direction === 'rtl';
    const back = rtl ? 'ArrowRight' : 'ArrowLeft';
    const fwd = rtl ? 'ArrowLeft' : 'ArrowRight';
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (chars[i]) { chars.splice(i, 1); this.#setFrom(chars, i); }
      else if (i > 0) { chars.splice(i - 1, 1); this.#setFrom(chars, i - 1); }
    } else if (e.key === 'Delete') { e.preventDefault(); chars.splice(i, 1); this.#setFrom(chars, i); }
    else if (e.key === back && i > 0) { e.preventDefault(); this.#cells()[i - 1]!.focus(); }
    else if (e.key === fwd && i < this.length - 1) { e.preventDefault(); this.#cells()[i + 1]!.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); this.#cells()[0]!.focus(); }
    else if (e.key === 'End') { e.preventDefault(); this.#cells()[Math.min(this.value.length, this.length - 1)]!.focus(); }
  }

  #onPaste(i: number, e: ClipboardEvent) {
    if (this.readonly || this.off) return;
    e.preventDefault();
    const text = [...(e.clipboardData?.getData('text') ?? '')].filter((c) => this.#allowed(c));
    if (!text.length) return;
    const chars = [...this.value];
    text.forEach((c, k) => { chars[i + k] = this.type === 'alphanumeric' ? c.toUpperCase() : c; });
    this.#setFrom(chars.slice(0, this.length), i + text.length);
  }

  /** Clicking an empty box focuses the first empty one (codes fill left to right). */
  #onFocus(i: number, e: FocusEvent) {
    const firstEmpty = Math.min(this.value.length, this.length - 1);
    if (i > firstEmpty) this.#cells()[firstEmpty]!.focus();
    else (e.target as HTMLInputElement).select();
  }

  override render() {
    const chars = [...this.value];
    const group = this.separator && this.separator > 0 && this.separator < this.length && this.length % this.separator === 0 ? this.separator : 0;
    const cells = Array.from({ length: this.length }, (_, i) => html`
      ${group && i > 0 && i % group === 0 ? html`<span class="pm-pin-sep" part="separator" aria-hidden="true">${this.separatorText}</span>` : nothing}
      <input class="pm-input pm-pin-cell" part="cell" id=${i === 0 ? this.controlId : `${this.controlId}-${i}`}
        ?data-control=${i === 0} type=${this.mask ? 'password' : 'text'} inputmode=${this.type === 'numeric' ? 'numeric' : 'text'}
        autocomplete=${i === 0 ? 'one-time-code' : 'off'} maxlength=${i === 0 ? this.length : 1} .value=${chars[i] ?? ''}
        aria-label=${translate(this, 'Character {n} of {total}', { n: i + 1, total: this.length })} ?disabled=${this.off} ?readonly=${this.readonly}
        aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(i === 0 ? this.describedBy() : undefined)}
        @input=${(e: InputEvent) => this.#onInput(i, e)} @keydown=${(e: KeyboardEvent) => this.#onKey(i, e)}
        @paste=${(e: ClipboardEvent) => this.#onPaste(i, e)} @focus=${(e: FocusEvent) => this.#onFocus(i, e)} @blur=${this.onBlur} />`);
    return this.field(html`<div class="pm-pin" part="group" role="group" aria-label=${ifDefined(this.label)} data-size=${this.size ?? nothing}>${cells}</div>`);
  }
}

defineElement('pm-pin-input', PmPinInput);

declare global {
  interface HTMLElementTagNameMap {
    'pm-pin-input': PmPinInput;
  }
}
