import type { On } from '../listener';
import { msg as translate } from '../messages';
import { enterSubmits } from '../enter-submit';
import { html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { defineElement } from '../base';
import { transitionSheet } from '../transition-sheet';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import sheetCss from '../styles/sheet';
import { ListPicker } from '../list-picker';
import phoneCss from '../styles/phone-input';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import { elementLocale } from '../locale';
import { DIAL, abroad, countryOf, digits, fits, national, withoutExtension, written } from '../phone-number';
import type { TransitionName } from '../transition';
import { arrowIcon } from '../named-icon';

export { countryOf } from '../phone-number';

/** A value as the field shows it: the text in it, the country, whether the text stood behind a calling code, and the value itself. */
interface PhoneNumber { text: string; country: string | undefined; behind: boolean; value: string }

const flag = (iso: string) => String.fromCodePoint(...[...iso].map((c) => 0x1f1a5 + c.charCodeAt(0)));

export interface PmPhoneInputEvents extends PmFormControlEvents {
  'pm-input': { value: string; country: string; national: string };
  'pm-change': { value: string; country: string; national: string };
}

/**
 * Phone input: a country picker and a telephone field that give one international number.
 *
 * `value` is the number in international form (`+14155550123`), which is what the form submits. A value that the app sets
 * in that form stays as it is. People type or paste a number as they know it: with spaces, dashes or brackets, with the
 * leading zero of its country (`07911 123456`, `+44 (0)7911 123456`), or with `00` for the plus. A number with a plus
 * sets the country, any other one belongs to the country that is shown. An extension ("ext. 45") is left out.
 *
 * The country list is Prismora's own (themed, searchable by name or code, a sheet on phones). Country names come from the
 * browser in the page's language.
 *
 * It checks the length: 8 to 15 digits with the country code (7 in a few small countries), and 11 for the codes `+1` and
 * `+7`. It does not know each country's numbering plan, so verify the number on your server or by sending a code.
 * @tag pm-phone-input
 * @fires pm-input - While typing. `detail.value` (international), `detail.country` and `detail.national`.
 * @fires pm-change - The number or the country was committed. Same detail.
 * @csspart control - The native telephone input.
 * @csspart country - The country button.
 * @csspart popup - The list of countries.
 * @example <pm-phone-input label="Mobile number" name="phone" country="GB" required></pm-phone-input>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its country list opens and closes (default scale, from the field; a phone sheet slides up).
 */
export class PmPhoneInput extends PmFormControl<PmPhoneInputEvents> {
  static override componentName = 'phone-input';
  static override styles = [...PmFormControl.styles, transitionSheet, inputCss, listboxCss, sheetCss, phoneCss];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    country: { reflect: true }, countries: {}, placeholder: {}, countryLabel: { attribute: 'country-label' }, autocomplete: {},
    _national: { state: true },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  /** Selected country as a two-letter code, e.g. `GB`. Default: the region of the page's or the browser's language, else `US`. */
  declare country?: string | undefined;
  /** Offer only these countries, in this order: `countries="US,CA,MX"`. */
  declare countries?: string | undefined;
  declare placeholder?: string | undefined;
  /** Accessible name of the country picker (default "Country"). */
  declare countryLabel?: string | undefined;
  /** Autofill hint of the number field (default `tel`: the browser brings the number with its country). With `tel-national`
   * it leaves the country out, and the number is read in the country that is shown. */
  declare autocomplete?: string | undefined;
  declare _national: string;

  #written = '';
  /** The text in the field stood behind a calling code, which the country shows now. Digits that follow can still make
   * it a longer code: `+1`, then `684`. */
  #behind = false;
  #picker = new ListPicker(this, {
    options: () => this.#options().map(([c, name]) => ({ value: c, label: name, lead: flag(c), hint: `+${DIAL[c]}`, keywords: `${c} +${DIAL[c]} ${DIAL[c]}` })),
    value: () => this.#iso(),
    choose: (c) => this.#setCountry(c),
    label: () => this.countryLabel ?? translate(this, 'Country'),
    searchable: () => this.#list().length > 8,
  }, 'pick');

  constructor() {
    super();
    enterSubmits(this, () => this.internals.form, this.onDone);
    // Out of the element: the country is a part of the number.
    this.addEventListener('focusout', () => this.onBlur());
    this._national = '';
  }

  #default(): string {
    const lang = elementLocale(this) ?? '';
    const region = /[-_]([A-Za-z]{2})\b/.exec(lang)?.[1]?.toUpperCase();
    const list = this.#list();
    return region && list.includes(region) ? region : (list.includes('US') ? 'US' : list[0] ?? 'US');
  }
  #list(): string[] {
    const only = (this.countries ?? '').split(',').map((c) => c.trim().toUpperCase()).filter((c) => DIAL[c]);
    return only.length ? only : Object.keys(DIAL);
  }
  #iso(country = this.country): string { return country && DIAL[country.toUpperCase()] ? country.toUpperCase() : this.#default(); }

  /** The country to show for a number: `now` if it has the calling code too (CA for +1), else the first one offered. */
  #countryFor(number: string, now: string | undefined): string | undefined {
    const iso = countryOf(number);
    const offered = this.#list().filter((c) => iso && DIAL[c] === DIAL[iso]);
    return offered.find((c) => c === now) ?? offered[0];
  }
  #compose(text = this._national, iso = this.#iso(), behind = this.#behind): string {
    if (text.startsWith('+')) return `+${digits(text)}`;
    const number = national(text, iso, behind);
    return number && `+${number}`;
  }
  /** A value from outside (attribute, property, form reset or restore), split into country and number. */
  #split(value: string): PhoneNumber {
    const given = (value ?? '').trim();
    const plain = withoutExtension(given);
    const number = abroad(plain, this.#iso());
    // The country of a number is shown even when it is not offered.
    const iso = number && (this.#countryFor(number, this.country?.toUpperCase()) ?? countryOf(number));
    const country = iso || this.country, behind = !!iso;
    const text = iso ? number.slice(DIAL[iso]?.length) : number === undefined ? written(plain).trim() : `+${number}`;
    // A number in the international form is the app's and stays as it is. Any other text is read like a typed one.
    return { text, country, behind, value: /^\+\d+$/.test(given) ? given : this.#compose(text, this.#iso(country), behind) };
  }
  /** What the form is to know now. A value that a script has set is split as the field draws: its `country` may be set after it. */
  #current(): Pick<PhoneNumber, 'value' | 'text'> {
    return this.value === this.#written ? { value: this.value, text: this._national } : this.#split(this.value);
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('value') && this.value !== this.#written) {
      const { text, country, behind, value } = this.#split(this.value);
      this.#behind = behind;
      this.country = country;
      this._national = text;
      this.value = this.#written = value;
    }
  }

  get #detail() { return { value: this.value, country: this.#iso(), national: this._national }; }
  protected override onChange() { super.onChange(this.#detail); }
  #onNumber = (e: On<HTMLInputElement>) => {
    const input = e.currentTarget;
    // A letter typed by mistake is dropped, and the digits behind it stay. In a text that comes as a whole (a paste, autofill)
    // a letter behind the number begins an extension.
    const typed = e instanceof InputEvent && /^insert(Composition)?Text$/.test(e.inputType);
    let text = typed ? input.value : withoutExtension(input.value);
    const now = this.#iso();
    let number = abroad(text, now);
    const plus = number !== undefined;
    // A text that does not go on from the last one is a new number: nothing of the old one counts for it.
    this.#behind = plus || (this.#behind && text.startsWith(this._national));
    if (this.#behind) {
      number ??= DIAL[now] + digits(text);
      const next = this.#countryFor(number, now);
      if (!next) text = `+${number}`;
      else {
        this.country = next;
        if (plus || next !== now) text = number.slice(DIAL[next]?.length);
      }
    }
    this._national = written(text);
    this.typedOver ??= this.value;
    this.value = this.#written = this.#compose();
    this.emit('pm-input', this.#detail);
  };
  #setCountry(c: string) {
    this.#behind = false;
    this._national = this._national.replace(/^\+/, '');
    this.country = c;
    this.value = this.#written = this.#compose();
    this.emit('pm-input', this.#detail);
    this.emit('pm-change', this.#detail);
  }

  #cache?: { key: string; options: [string, string][] };
  /** Countries with their names in the page's language, sorted by name (or in the order of `countries`). */
  #options(): [string, string][] {
    const lang = elementLocale(this) ?? 'en';
    const key = `${lang}|${this.countries ?? ''}`;
    if (this.#cache?.key === key) return this.#cache.options;
    let names: Intl.DisplayNames | undefined;
    try { names = new Intl.DisplayNames([lang, 'en'], { type: 'region' }); } catch { try { names = new Intl.DisplayNames(['en'], { type: 'region' }); } catch { /* codes only */ } }
    const name = (c: string) => { try { return names?.of(c) ?? c; } catch { return c; } };
    const options = this.#list().map((c): [string, string] => [c, name(c)]);
    if (!this.countries) options.sort((a, b) => a[1].localeCompare(b[1], lang));
    this.#cache = { key, options };
    return options;
  }

  protected override syncFormValue() { const { value } = this.#current(); this.setFormValue(value, value); }
  protected override syncValidity() {
    const c = this.control;
    if (!c) return;
    const { value, text } = this.#current();
    if (!value && this.required) this.internals.setValidity({ valueMissing: true }, translate(this, 'Enter a phone number.'), c);
    else if (value && (text.startsWith('+') || !fits(value.slice(1)))) this.internals.setValidity({ typeMismatch: true }, translate(this, 'Enter the full phone number.'), c);
    else this.internals.setValidity({});
  }

  override render() {
    const iso = this.#iso();
    const list = this.#list();
    const off = this.off || this.readonly;
    const name = this.#options().find(([c]) => c === iso)?.[1] ?? iso;
    const a = this.#picker.triggerAttrs();
    return this.field(html`<div class="pm-phone" data-size=${this.size ?? nothing}>
      <button type="button" class="pm-phone-country" part="country" role="combobox" aria-haspopup="listbox"
        aria-label="${this.countryLabel ?? translate(this, 'Country')}: ${name} +${DIAL[iso]}" aria-expanded=${a.expanded} aria-controls=${a.controls}
        aria-activedescendant=${a.active ?? nothing} ?disabled=${this.off || list.length < 2} aria-readonly=${this.readonly ? 'true' : nothing}
        @click=${(e: On<HTMLElement>) => { if (!off) this.#picker.toggle(e.currentTarget); }}
        @keydown=${(e: On<HTMLElement, KeyboardEvent>) => { if (!off) this.#picker.onKey(e, e.currentTarget); }}>
        <span class="pm-phone-flag" aria-hidden="true">${flag(iso)}</span><span aria-hidden="true">+${DIAL[iso]}</span>
        ${arrowIcon()}
      </button>
      ${this.#picker.render()}
      <input data-control part="control" class="pm-input" id=${this.controlId} type="tel" inputmode="tel" autocomplete=${this.autocomplete ?? 'tel'}
        .value=${live(this._national)} placeholder=${ifDefined(this.placeholder)} data-size=${ifDefined(this.size)}
        ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly}
        aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(this.describedBy())}
        @input=${this.#onNumber} @change=${this.onDone} />
    </div>`);
  }
}

defineElement('pm-phone-input', PmPhoneInput);

declare global {
  interface HTMLElementTagNameMap {
    'pm-phone-input': PmPhoneInput;
  }
}
