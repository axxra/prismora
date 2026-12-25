import { msg as translate } from '../messages';
import { enterSubmits } from '../enter-submit';
import { localDigits } from '../local-date';
import { html, isServer, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineShadow as defineElement } from '../register';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import inputCss from '../styles/input';
import { beforePaint } from '../look';
import { lineIcon, namedIcon } from '../named-icon';
import { CLOSE } from '../shapes';
import { showFilled, slotHidden } from '../slot';

export interface PmInputEvents extends PmFormControlEvents { 'pm-clear': void }

/**
 * Single-line text field for text, email, numbers, passwords, search and more.
 * @tag pm-input
 * @slot end - Trailing adornment.
 * @slot start - Leading adornment (icon or text such as "https://").
 * @csspart control - The native input.
 * @csspart counter - Character counter (with `show-count`).
 * @fires pm-clear - The clear button was pressed.
 * @example <pm-input label="Email" type="email" name="email" required></pm-input>
 */
export class PmInput extends PmFormControl<PmInputEvents> {
  static override styles = [...PmFormControl.styles, inputCss];
  static override componentName = 'input';
  static override properties: PropertyDeclarations = { mask: {}, strength: { type: Boolean }, iconStart: { attribute: 'icon-start', reflect: true }, iconEnd: { attribute: 'icon-end', reflect: true },
    type: {},
    placeholder: {},
    autocomplete: {},
    inputmode: {},
    pattern: {},
    minlength: { type: Number },
    maxlength: { type: Number },
    min: {},
    max: {},
    step: {},
    clearable: { type: Boolean },
    passwordToggle: { type: Boolean, attribute: 'password-toggle' },
    showCount: { type: Boolean, attribute: 'show-count' },
    _revealed: { state: true },
  };
  /** Registered icon name shown before the content (see `registerIcons`); a `start` slot overrides it. */
  declare iconStart?: string | undefined;
  /** Registered icon name shown after the content (see `registerIcons`); an `end` slot overrides it. */
  declare iconEnd?: string | undefined;
  /** Shows a clear (✕) button when there is a value. */
  declare clearable: boolean;
  /** For `type="password"`: a button to show/hide the password. */
  declare passwordToggle: boolean;
  /** Shows "n / maxlength" (or "n" without maxlength) under the input. */
  declare showCount: boolean;
  declare _revealed: boolean;
  declare type: string;
  declare placeholder?: string | undefined;
  /** Autofill hint (the HTML `autocomplete`). With `off` the browser does not keep the text for Back or a reload either. */
  declare autocomplete?: string | undefined;
  /** Virtual keyboard to show on touch devices (the HTML `inputmode`). */
  declare inputmode?: string | undefined;
  /** Regular expression the value must match. */
  declare pattern?: string | undefined;
  declare minlength?: number | undefined;
  declare maxlength?: number | undefined;
  declare min?: string | undefined;
  declare max?: string | undefined;
  declare step?: string | undefined;
  /** Input mask: `9` a digit, `a` a letter, `*` either; other characters are typed for the user. E.g. `mask="(999) 999-9999"`, `mask="99/99"`, `mask="aa-9999"`. */
  declare mask?: string | undefined;
  /** Show a strength bar under a password field (length and character variety; a guide, not a security check). */
  declare strength: boolean;

  constructor() {
    super();
    enterSubmits(this, () => this.internals.form, this.onDone);
    // Out of the element: the buttons in the field belong to it.
    this.addEventListener('focusout', () => this.onBlur());
    this.type = 'text';
    this.clearable = false;
    this.passwordToggle = false;
    this.showCount = false;
    this._revealed = false;
    this.strength = false;
  }

  /** Also when the app shows the password as text (`type="text"`) with a button of its own: it stays a password. */
  #password = false;
  protected override get secret(): boolean { return (this.#password ||= this.type === 'password') || super.secret; }

  protected override onInput(e: Event) {
    if (!this.mask || this.#fitted(e.target as HTMLInputElement, this.mask, e)) super.onInput(e);
  }
  /**
   * Write the mask into what was typed, with the caret behind the character it was behind. False while an on-screen
   * keyboard or an input method still puts a word together that does not fit: another text there and it starts over.
   */
  #fitted(el: HTMLInputElement, mask: string, e: Event): boolean {
    const at = el.selectionStart;
    const raw = shortened(el.value, mask, /\bcc-exp\b/.test(this.autocomplete ?? ''));
    let before = raw === el.value ? raw.slice(0, at ?? undefined) : raw, after = raw.slice(before.length);
    let text = applyMask(before + after, mask);
    if (e instanceof InputEvent) {
      if (e.isComposing) return text === el.value;
      // Only a character of the mask was deleted: the one beside it that was typed goes.
      const side = text === this.value && /^delete.*(Back|For)ward$/.exec(e.inputType)?.[1];
      if (side === 'Back') before = applyMask(before, mask).slice(0, -1);
      else if (side) after = after.replace(/^[^\p{L}\p{Nd}]*./u, '');
      if (side) text = applyMask(before + after, mask);
    }
    if (text !== el.value) {
      el.value = text;
      const caret = applyMask(before, mask).length;
      if (at !== null && el.matches(':focus')) el.setSelectionRange(caret, caret);
    }
    return true;
  }

  #ro?: ResizeObserver | undefined;
  override connectedCallback() {
    super.connectedCallback();
    if (this.hasUpdated) this.#observe();
  }
  protected override firstUpdated(changed: PropertyValues<this>): void {
    super.firstUpdated(changed);
    this.#observe();
  }
  #observe() {
    if (typeof ResizeObserver === 'undefined') return;
    // In the next frame: in a popover the room for the buttons makes the field wider, and a size that changes in the
    // frame it was reported in is a "ResizeObserver loop" error, which error monitors record.
    this.#ro = new ResizeObserver(() => requestAnimationFrame(() => this.#measure()?.()));
    // What stands beside the text too: a unit or a counter changes its words.
    for (const box of this.renderRoot.querySelectorAll('.pm-input-group, [data-slot]')) this.#ro.observe(box);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#ro?.disconnect(); }
  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    beforePaint(this, this.#measure);
  }
  /** Pad the input by the real width of adornments and action buttons. */
  #measure = () => {
    const g = this.renderRoot.querySelector<HTMLElement>('.pm-input-group');
    if (!g) return;
    const w = (sel: string) => g.querySelector<HTMLElement>(sel)?.offsetWidth ?? 0;
    const end = w('[data-slot="end"]');
    const actions = w('.pm-input-actions');
    const widths = { '--_start': w('[data-slot="start"]'), '--_end-slot': end, '--_end': end + actions + (actions && !end ? 4 : 0) };
    return () => { for (const [name, width] of Object.entries(widths)) if (width) g.style.setProperty(name, `${width}px`); else g.style.removeProperty(name); };
  };

  #adorned = (e: Event) => { showFilled(e); beforePaint(this, this.#measure); };

  #clear() {
    this.value = '';
    this.emit('pm-input', { value: '' });
    this.emit('pm-change', { value: '' });
    this.emit('pm-clear');
    this.control?.focus();
  }

  // A meter in four steps: the ground, the colours and the height of one.
  #strength() {
    const score: number = this.value ? passwordStrength(this.value) : -1;
    const tone = ['danger', 'danger', 'warning', 'success', 'success'][Math.max(score, 0)];
    const text = (['Too short', 'Weak', 'Fair', 'Good', 'Strong'] as const)[score];
    return html`<span part="strength" style="display:grid;grid-template-columns:repeat(4,1fr) auto;align-items:center;gap:calc(var(--pm-space-1) * 0.75);font-size:var(--pm-font-size-xs);color:var(--pm-color-fg-muted)">
      ${[1, 2, 3, 4].map((n) => html`<span style="block-size:max(0.25rem,var(--pm-sf-track-min));border-radius:var(--pm-radius-control);background:${score >= n ? `var(--pm-sf-solid-image),var(--pm-color-${tone}-mark,var(--pm-color-${tone}-text))` : 'var(--pm-sf-active);box-shadow:var(--pm-sf-well-shadow)'}"></span>`)}
      <span aria-live="polite" style="min-inline-size:5em;text-align:end">${text ? html`<span class="pm-visually-hidden">${translate(this, 'Password strength: {strength}', { strength: translate(this, text) })}</span><span aria-hidden="true">${translate(this, text)}</span>` : nothing}</span>
    </span>`;
  }

  override render() {
    const adornment = (name: 'start' | 'end', icon?: string) => {
      // Always there, empty and hidden: what an app puts into the field later shows at once.
      return html`<span data-slot=${name} .hidden=${isServer && !icon ? true : slotHidden(this, name, !!icon)}><slot name=${name} @slotchange=${this.#adorned}>${namedIcon(icon)}</slot></span>`;
    };
    const editable = !this.off && !this.readonly;
    const showClear = this.clearable && editable && this.value.length > 0;
    const showToggle = this.passwordToggle && this.type === 'password' && !this.off;
    // The groups of a masked number keep their order on a page from right to left, and stand where its lines start. (Chrome has the name with its prefix.)
    const order = this.mask ? 'unicode-bidi:plaintext;text-align:-webkit-match-parent;text-align:match-parent' : nothing;
    // While a button in the field is pressed the focus stays in the text. (Safari gives a button none: the field would count as left.)
    const keep = (e: Event) => e.preventDefault();
    return this.field(html`<div class="pm-input-group">
      ${adornment('start', this.iconStart)}
      <input
        data-control
        part="control"
        class="pm-input"
        id=${this.controlId}
        type=${this.type === 'password' && this._revealed ? 'text' : this.type}
        value=${isServer && this.type !== 'password' ? this.value : nothing}
        name=${ifDefined(this.name)}
        style=${order}
        placeholder=${ifDefined(this.placeholder)}
        autocomplete=${ifDefined(this.autocomplete as never)}
        inputmode=${ifDefined(this.inputmode as never)}
        pattern=${ifDefined(this.pattern)}
        minlength=${ifDefined(this.minlength)}
        maxlength=${ifDefined(this.maxlength)}
        min=${ifDefined(this.min)}
        max=${ifDefined(this.max)}
        step=${ifDefined(this.step)}
        data-size=${ifDefined(this.size)}
        ?required=${this.required}
        ?disabled=${this.off}
        ?readonly=${this.readonly}
        aria-invalid=${this.showInvalid ? 'true' : nothing}
        aria-describedby=${ifDefined([this.describedBy(), this.showCount ? `${this.controlId}-count` : ''].filter(Boolean).join(' ') || undefined)}
        ?data-custom-controls=${this.type === 'search' && this.clearable}
        @input=${this.onInput}
        @compositionend=${(e: Event) => { if (this.mask && this.control?.value !== this.value) this.onInput(e); }}
        @change=${this.onDone}
      />
      ${showClear || showToggle ? html`<span class="pm-input-actions" @mousedown=${keep}>
        ${showClear ? html`<button type="button" class="pm-input-action" part="clear" aria-label=${translate(this, 'Clear')} @click=${this.#clear}>
          ${lineIcon(CLOSE)}</button>` : nothing}
        ${showToggle ? html`<button type="button" class="pm-input-action" part="password-toggle" aria-pressed=${this._revealed ? 'true' : 'false'}
            aria-label=${this._revealed ? translate(this, 'Hide password') : translate(this, 'Show password')} @click=${() => { this._revealed = !this._revealed; }}>
          ${this._revealed
            ? html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 4l16 16M10.6 6A8.6 8.6 0 0 1 12 5.5c6 0 9.5 6.5 9.5 6.5a16 16 0 0 1-2.6 3.4M6.6 7.6A15.6 15.6 0 0 0 2.5 12S6 18.5 12 18.5a8.7 8.7 0 0 0 4.4-1.2M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>`
            : html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2.5 12S6 5.5 12 5.5 21.5 12 21.5 12 18 18.5 12 18.5 2.5 12 2.5 12z"/><circle cx="12" cy="12" r="3"/></svg>`}
        </button>` : nothing}
      </span>` : nothing}
      ${adornment('end', this.iconEnd)}
    </div>
    ${this.strength && this.type === 'password' ? this.#strength() : nothing}
    ${this.showCount ? html`<span class="pm-input-counter" part="counter" id=${`${this.controlId}-count`} ?data-over=${!!this.maxlength && this.value.length > this.maxlength}
      >${this.value.length}${this.maxlength ? ` / ${this.maxlength}` : ''}<span class="pm-visually-hidden"> ${translate(this, 'characters')}</span></span>` : nothing}`, this.value);
  }
}

/**
 * What a browser fills in, or a person pastes, can say more than a mask of digits has room for, and cut off at the end it
 * would be another number: of the expiry of a card the year keeps its last two digits ("09/2029"), and a phone number
 * loses its country code ("+1 415 …").
 */
function shortened(raw: string, mask: string, expiry: boolean): string {
  const room = mask.split('9').length - 1;
  if (expiry && room === 4) return raw.replace(/^(\P{Nd}*\p{Nd}{1,2}\P{Nd}+)\p{Nd}{2}(\p{Nd}{2})\P{Nd}*$/u, '$1$2');
  const digits = localDigits(raw).replace(/\D/g, '');
  return digits.length > room && /^\D*\+/.test(raw) && !/[+a*]/.test(mask) ? digits.slice(-room) : raw;
}

/** Fit `raw` to a mask: `9` digit (of any script, written 0 to 9), `a` letter, `*` letter or digit; literals are inserted. Stops at the first missing character. */
export function applyMask(raw: string, mask: string): string {
  raw = localDigits(raw);
  const fits = (m: string, c: string) => (m === '9' ? /\d/.test(c) : m === 'a' ? /\p{L}/u.test(c) : /[\p{L}\d]/u.test(c));
  let out = ''; let i = 0;
  for (const m of mask) {
    if (!'9a*'.includes(m)) { if (i >= raw.length) break; out += m; if (raw[i] === m) i++; continue; }
    while (i < raw.length && !fits(m, raw[i]!)) i++;
    if (i >= raw.length) break;
    out += raw[i++];
  }
  // Drop literals left hanging at the end, so Backspace keeps working.
  while (out && !/[\p{L}\d]/u.test(out.at(-1)!)) out = out.slice(0, -1);
  return out;
}

/** Rough password strength, 0 (too short) to 4 (strong), from length and character variety. */
export function passwordStrength(value: string): 0 | 1 | 2 | 3 | 4 {
  if (value.length < 8) return 0;
  const kinds = [/[a-z]/, /[A-Z]/, /\d/, /[^A-Za-z0-9]/].filter((r) => r.test(value)).length;
  const score = (value.length >= 12 ? 1 : 0) + (value.length >= 16 ? 1 : 0) + (kinds >= 2 ? 1 : 0) + (kinds >= 3 ? 1 : 0);
  return Math.max(1, Math.min(4, score)) as 1 | 2 | 3 | 4;
}

defineElement('pm-input', PmInput);

declare global {
  interface HTMLElementTagNameMap {
    'pm-input': PmInput;
  }
}
