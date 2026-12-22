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
import type { TransitionName } from '../transition';

/**
 * Country calling codes by ISO 3166 code. Where countries share a code, the one a bare number most often
 * belongs to comes first (US before CA, GB before JE), so a pasted "+44…" picks it.
 */
const CODES = 'US1 CA1 GB44 AU61 DE49 FR33 IN91 CN86 JP81 BR55 MX52 ES34 IT39 NL31 RU7 KZ7 '
  + 'AF93 AL355 DZ213 AS1684 AD376 AO244 AI1264 AG1268 AR54 AM374 AW297 AT43 AZ994 BS1242 BH973 BD880 BB1246 BY375 BE32 '
  + 'BZ501 BJ229 BM1441 BT975 BO591 BA387 BW267 IO246 VG1284 BN673 BG359 BF226 BI257 KH855 CM237 CV238 KY1345 CF236 '
  + 'TD235 CL56 CO57 KM269 CG242 CD243 CK682 CR506 CI225 HR385 CU53 CW599 BQ599 CY357 CZ420 DK45 DJ253 DM1767 DO1809 '
  + 'EC593 EG20 SV503 GQ240 ER291 EE372 SZ268 ET251 FK500 FO298 FJ679 FI358 AX358 GF594 PF689 GA241 GM220 GE995 GH233 '
  + 'GI350 GR30 GL299 GD1473 GP590 BL590 MF590 GU1671 GT502 GG44 GN224 GW245 GY592 HT509 HN504 HK852 HU36 IS354 ID62 '
  + 'IR98 IQ964 IE353 IM44 IL972 JM1876 JE44 JO962 KE254 KI686 XK383 KW965 KG996 LA856 LV371 LB961 LS266 LR231 LY218 '
  + 'LI423 LT370 LU352 MO853 MG261 MW265 MY60 MV960 ML223 MT356 MH692 MQ596 MR222 MU230 RE262 YT262 FM691 MD373 MC377 '
  + 'MN976 ME382 MS1664 MA212 MZ258 MM95 NA264 NR674 NP977 NC687 NZ64 NI505 NE227 NG234 NU683 NF672 KP850 MK389 MP1670 '
  + 'NO47 OM968 PK92 PW680 PS970 PA507 PG675 PY595 PE51 PH63 PL48 PT351 PR1787 QA974 RO40 RW250 SH290 KN1869 LC1758 '
  + 'PM508 VC1784 WS685 SM378 ST239 SA966 SN221 RS381 SC248 SL232 SG65 SX1721 SK421 SI386 SB677 SO252 ZA27 KR82 SS211 '
  + 'LK94 SD249 SR597 SE46 CH41 SY963 TW886 TJ992 TZ255 TH66 TL670 TG228 TK690 TO676 TT1868 TN216 TR90 TM993 TC1649 '
  + 'TV688 UG256 UA380 AE971 UY598 UZ998 VU678 VA39 VE58 VN84 VI1340 WF681 YE967 ZM260 ZW263';
const DIAL: Record<string, string> = Object.fromEntries(CODES.split(' ').map((c) => [c.slice(0, 2), c.slice(2)]));
/** These write the leading zero of a national number in the international form too. */
const KEEP_ZERO = new Set(['IT', 'VA', 'SM', 'CI', 'BJ', 'BF', 'CG']);
const digits = (s: string) => s.replace(/\D/g, '');
const flag = (iso: string) => String.fromCodePoint(...[...iso].map((c) => 0x1f1a5 + c.charCodeAt(0)));

/** Country of an international number: the longest calling code that starts it. */
export function countryOf(e164: string): string | undefined {
  const d = digits(e164);
  for (let len = 4; len > 0; len--) {
    const code = d.slice(0, len);
    const iso = Object.keys(DIAL).find((k) => DIAL[k] === code);
    if (iso) return iso;
  }
  return undefined;
}

export interface PmPhoneInputEvents extends PmFormControlEvents {
  'pm-input': { value: string; country: string; national: string };
  'pm-change': { value: string; country: string; national: string };
}

/**
 * Phone input: a country picker and a telephone field that give one international number.
 *
 * `value` is the number in international form (`+14155550123`), which is what the form submits; the reader types
 * the national number as they know it, with spaces or dashes if they like. Pasting a number that starts with `+`
 * sets the country. The country list is Prismora's own (themed, searchable by name or code, a sheet on phones). Country names come from the browser in the page's language. It checks the length (8 to 15
 * digits with the country code); it does not know each country's numbering plan, so verify the number on your
 * server or by sending a code.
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
  /** Autofill hint of the number field (default `tel-national`). */
  declare autocomplete?: string | undefined;
  declare _national: string;

  #written = '';
  #international = false;
  #picker = new ListPicker(this, {
    options: () => this.#options().map(([c, name]) => ({ value: c, label: name, lead: flag(c), hint: `+${DIAL[c]}`, keywords: `${c} +${DIAL[c]} ${DIAL[c]}` })),
    value: () => this.#iso(),
    choose: (c) => this.#setCountry(c),
    label: () => this.countryLabel ?? translate(this, 'Country'),
    searchable: () => this.#list().length > 8,
    empty: () => translate(this, 'No country matches'),
  }, 'pick');

  constructor() {
    super();
    enterSubmits(this, () => this.internals.form);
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
  #iso(): string { return this.country && DIAL[this.country.toUpperCase()] ? this.country.toUpperCase() : this.#default(); }

  /** National digits as written in the international form. */
  #significant(iso: string, national: string): string {
    const d = digits(national);
    if (this.#international || KEEP_ZERO.has(iso)) return d;
    if (DIAL[iso] === '1') return d.replace(/^1(?=\d{10}$)/, '');
    if (DIAL[iso] === '7') return d.replace(/^8(?=\d{10}$)/, '');
    return iso === 'HU' ? d.replace(/^06/, '') : d.replace(/^0/, '');
  }
  #compose(): string {
    if (this._national.startsWith('+')) return '+' + digits(this._national);
    const iso = this.#iso();
    const d = this.#significant(iso, this._national);
    return d ? `+${DIAL[iso]}${d}` : '';
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // A value set from outside (attribute, property, form reset or restore): split it into country and number.
    if (changed.has('value') && this.value !== this.#written) {
      const v = (this.value ?? '').trim();
      this.#international = v.startsWith('+');
      if (this.#international) {
        const iso = countryOf(v);
        if (iso) {
          // Keep the chosen country when it shares the code (CA for +1), unless it is not offered.
          const keep = this.country && DIAL[this.country.toUpperCase()] === DIAL[iso] ? this.country.toUpperCase() : iso;
          this.country = this.#list().includes(keep) ? keep : iso;
          this._national = digits(v).slice(DIAL[iso]!.length);
        } else this._national = '+' + digits(v);
      // What the field itself would accept: text that is no number is not kept in it.
      } else this._national = v.replace(/[^\d\s().-]/g, '').trim();
      this.#written = this.value = this.#compose();
    }
  }

  #emit(name: 'pm-input' | 'pm-change') {
    this.emit(name, { value: this.value, country: this.#iso(), national: this._national });
  }
  #onNumber = (e: Event) => {
    const input = e.target as HTMLInputElement;
    let text = input.value;
    // A partial calling code must survive the next keystroke, including shared +1 prefixes.
    const plus = text.trimStart().startsWith('+');
    if (plus || !text) this.#international = plus;
    if (this.#international && text) {
      const full = (plus ? '' : DIAL[this.#iso()]) + digits(text);
      const iso = countryOf(full);
      const current = this.#iso();
      const next = iso && DIAL[current] === DIAL[iso] ? current : iso;
      if (!next || !this.#list().includes(next)) text = '+' + full;
      else {
        this.country = next;
        if (plus || next !== current) text = full.slice(DIAL[next]!.length);
      }
    }
    this._national = text.replace(/[^\d\s().+-]/g, '');
    this.#written = this.value = this.#compose();
    this.#emit('pm-input');
  };
  #setCountry(c: string) {
    this.#international = false;
    this._national = this._national.replace(/^\+/, '');
    this.country = c;
    this.#written = this.value = this.#compose();
    this.#emit('pm-input');
    this.#emit('pm-change');
    this.onBlur();
  }
  #onCommit = () => { this.onBlur(); this.#emit('pm-change'); };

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

  protected override syncValidity() {
    const c = this.control;
    if (!c) return;
    const count = digits(this.value).length;
    if (this.error) this.internals.setValidity({ customError: true }, this.error, c);
    else if (!this.value && this.required) this.internals.setValidity({ valueMissing: true }, translate(this, 'Enter a phone number.'), c);
    else if (this.value && (count < 8 || count > 15 || this._national.startsWith('+'))) this.internals.setValidity({ typeMismatch: true }, translate(this, 'Enter the full phone number.'), c);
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
        @click=${(e: Event) => { if (!off) this.#picker.toggle(e.currentTarget as HTMLElement); }}
        @keydown=${(e: KeyboardEvent) => { if (!off) this.#picker.onKey(e, e.currentTarget as HTMLElement); }}>
        <span class="pm-phone-flag" aria-hidden="true">${flag(iso)}</span><span aria-hidden="true">+${DIAL[iso]}</span>
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
      </button>
      ${this.#picker.render()}
      <input data-control part="control" class="pm-input" id=${this.controlId} type="tel" inputmode="tel" autocomplete=${this.autocomplete ?? 'tel-national'}
        .value=${live(this._national)} placeholder=${ifDefined(this.placeholder)} data-size=${ifDefined(this.size)}
        ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly}
        aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(this.describedBy())}
        @input=${this.#onNumber} @change=${this.#onCommit} @blur=${this.onBlur} />
    </div>`);
  }
}

defineElement('pm-phone-input', PmPhoneInput);

declare global {
  interface HTMLElementTagNameMap {
    'pm-phone-input': PmPhoneInput;
  }
}
