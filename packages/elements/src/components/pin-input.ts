import type { On } from '../listener';
import { localDigits } from '../local-date';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineElement } from '../base';
import { usable } from '../warn';
import inputCss from '../styles/input';
import pinCss from '../styles/pin-input';
import { PmFormControl, type PmFormControlEvents } from './form-control';

export interface PmPinInputEvents extends PmFormControlEvents { 'pm-complete': { value: string } }

/**
 * PIN / one-time code input: one box per character, paste-aware, autofills SMS codes (`autocomplete="one-time-code"`).
 *
 * The boxes are one stop for the Tab key: it reaches the first empty box (the first box of a whole code), the arrow
 * keys, Home and End move between them, and the next Tab leaves the field. A whole code that is pasted fills every
 * box, wherever the focus is.
 * @tag pm-pin-input
 * @fires pm-complete - Every box is filled.
 * @csspart group - The row of boxes.
 * @csspart cell - The box of one character.
 * @csspart separator - The mark between two groups of boxes.
 * @example <pm-pin-input label="Verification code" length="6"></pm-pin-input>
 */
export class PmPinInput extends PmFormControl<PmPinInputEvents> {
  static override componentName = 'pin-input';
  static override styles = [...PmFormControl.styles, inputCss, pinCss, css``];
  static override properties: PropertyDeclarations = {
    length: { type: Number }, type: {}, mask: { type: Boolean }, separator: { type: Number }, separatorText: { attribute: 'separator-text' },
    _at: { state: true },
  };
  /** Number of characters (1 to 100). */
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
  /** The box that has the focus. */
  declare _at?: number | undefined;
  constructor() { super(); this.length = 6; this.type = 'numeric'; this.mask = false; this.separatorText = '–'; }

  protected override get secret(): boolean { return true; }

  #cells(): HTMLInputElement[] { return [...this.renderRoot.querySelectorAll<HTMLInputElement>('.pm-pin-cell')]; }
  /** What a text puts into the boxes: digits of any script as 0 to 9, letters as capitals. */
  #read(text: string) { return (localDigits(text).match(this.type === 'numeric' ? /\d/g : /[a-z\d]/gi) ?? []).map((c) => c.toUpperCase()); }
  /** The first empty box, or the last one. Codes fill from the start, so no box behind it takes the focus. */
  get #next() { return Math.min(this.value.length, this.length - 1); }
  /** Where Tab and `focus()` come in: the first empty box, or the first of a whole code (typing goes over it). */
  get #start() { return this.value.length < this.length ? this.value.length : 0; }
  /** The box the focus came in by. It carries the hint and the error, which are read once and not at every box. */
  #entry = 0;
  override focus(options?: FocusOptions) { this.#cells()[this.#start]?.focus(options); }

  protected override syncValidity() {
    const first = this.#cells()[0];
    if (!first) return;
    if (this.required && this.value.length < this.length) this.internals.setValidity({ valueMissing: true }, translate(this, 'Enter all {n} characters.', { n: this.length }), first);
    else this.internals.setValidity({});
  }

  #setFrom(chars: string[], focusIndex?: number) {
    const value = chars.join('').slice(0, this.length);
    const changed = value !== this.value;
    this.value = value;
    if (changed) this.emit('pm-input', { value });
    // Not when the visitor has gone on to another field (a code typed before the script came).
    if (focusIndex !== undefined && this.matches(':focus-within')) this.updateComplete.then(() => this.#cells()[Math.min(focusIndex, this.length - 1)]?.focus());
    if (changed && value.length === this.length) {
      this.emit('pm-change', { value });
      this.emit('pm-complete', { value });
    }
  }

  /** Put characters in from a box on (typing, autofill and a paste can bring several). A whole code starts at the first. */
  #fill(i: number, typed: string[]) {
    const from = typed.length < this.length ? i : 0;
    const chars = [...this.value];
    typed.forEach((c, k) => { chars[from + k] = c; });
    this.#setFrom(chars, from + typed.length);
  }

  #onInput(i: number, e: On<HTMLInputElement>) {
    const typed = this.#read(e.currentTarget.value);
    if (typed.length) this.#fill(i, typed);
    // Also when the code is still the same: the box can hold a letter that is not one of its characters, or two digits.
    this.requestUpdate();
  }

  #onKey(i: number, e: KeyboardEvent) {
    if (this.off || (this.readonly && (e.key === 'Backspace' || e.key === 'Delete'))) return;
    const chars = [...this.value];
    if (e.key === 'Backspace') {
      e.preventDefault();
      if (chars[i]) { chars.splice(i, 1); this.#setFrom(chars, i); }
      else if (i > 0) { chars.splice(i - 1, 1); this.#setFrom(chars, i - 1); }
    } else if (e.key === 'Delete') { e.preventDefault(); chars.splice(i, 1); this.#setFrom(chars, i); }
    else if (e.key === 'ArrowLeft' && i > 0) { e.preventDefault(); this.#cells()[i - 1]?.focus(); }
    else if (e.key === 'ArrowRight' && i < this.length - 1) { e.preventDefault(); this.#cells()[i + 1]?.focus(); }
    else if (e.key === 'Home') { e.preventDefault(); this.#cells()[0]?.focus(); }
    else if (e.key === 'End') { e.preventDefault(); this.#cells()[this.#next]?.focus(); }
  }

  #onPaste(i: number, e: ClipboardEvent) {
    if (this.readonly || this.off) return;
    e.preventDefault();
    const typed = this.#read(e.clipboardData?.getData('text') ?? '');
    if (typed.length) this.#fill(i, typed);
  }

  /** A box behind the first empty one hands the focus to it. */
  #onFocus(i: number, e: On<HTMLInputElement, FocusEvent>) {
    if (i > this.#next) { this.#cells()[this.#next]?.focus(); return; }
    this._at = i;
    e.currentTarget.select();
  }
  /** The field is left when the focus goes out of it, not when it moves to another box. */
  #onLeave = (e: FocusEvent) => {
    if (e.relatedTarget instanceof Node && this.renderRoot.contains(e.relatedTarget)) return;
    this._at = undefined;
    this.onBlur();
  };

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('length')) this.length = Math.min(100, Math.floor(usable(this, 'length', this.length, this.length >= 1) ?? 6));
  }
  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    const cells = this.#cells();
    // The boxes show `value`, whatever a key has put into them.
    cells.forEach((cell, i) => { const char = this.value[i] ?? ''; if (cell.value !== char) cell.value = char; });
    // The app cleared the code (a wrong one) while a later box has the focus: the next code goes in where it is empty.
    if (cells.slice(this.#next + 1).some((cell) => cell === this.shadowRoot?.activeElement)) cells[this.#next]?.focus();
  }

  override render() {
    const chars = [...this.value];
    if (this._at === undefined) this.#entry = this.#start;
    const stop = Math.min(this._at ?? this.#entry, this.length - 1);
    const group = this.separator && this.separator > 0 && this.separator < this.length && this.length % this.separator === 0 ? this.separator : 0;
    const cells = Array.from({ length: this.length }, (_, i) => html`
      ${group && i > 0 && i % group === 0 ? html`<span class="pm-pin-sep" part="separator" aria-hidden="true">${this.separatorText}</span>` : nothing}
      <input class="pm-input pm-pin-cell" part="cell" id=${i === 0 ? this.controlId : `${this.controlId}-${i}`}
        ?data-control=${i === 0} type=${this.mask ? 'password' : 'text'} inputmode=${this.type === 'numeric' ? 'numeric' : 'text'}
        autocomplete=${i === 0 ? 'one-time-code' : 'off'} maxlength=${i === 0 ? this.length : 1} tabindex=${i === stop ? 0 : -1} .value=${chars[i] ?? ''}
        aria-label=${translate(this, 'Character {n} of {total}', { n: i + 1, total: this.length })} ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly}
        aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(i === 0 || i === this.#entry ? this.describedBy() : undefined)}
        @input=${(e: On<HTMLInputElement>) => this.#onInput(i, e)} @keydown=${(e: KeyboardEvent) => this.#onKey(i, e)}
        @paste=${(e: ClipboardEvent) => this.#onPaste(i, e)} @focus=${(e: On<HTMLInputElement, FocusEvent>) => this.#onFocus(i, e)} />`);
    return this.field(html`<div class="pm-pin" part="group" role="group" aria-label=${this.named || nothing} data-size=${this.size ?? nothing} @focusout=${this.#onLeave}>${cells}</div>`);
  }
}

defineElement('pm-pin-input', PmPinInput);

declare global {
  interface HTMLElementTagNameMap {
    'pm-pin-input': PmPinInput;
  }
}
