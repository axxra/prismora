import type { On } from '../listener';
import { dayOf, localDateText } from '../local-date';
import { defaultMessage, msg as translate } from '../messages';
import { css, html, isServer, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineShadow as defineElement } from '../register';
import { deprecated } from '../deprecate';
import { closeOnEscape, PickerPopup } from '../picker-popup';
import { transitionSheet } from '../transition-sheet';
import sheetCss from '../styles/sheet';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import { parseISODate, toISODate, todayISO, utcDay } from './calendar';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import { elementLocale } from '../locale';
import { endless, inheritedBoolean } from '../attribute-properties';
import type { TransitionName } from '../transition';

/** `pm-input` is `never`: the value changes when a choice is made, which is `pm-change`. */
export interface PmDatePickerEvents extends PmFormControlEvents { 'pm-input': never; 'pm-open': void; 'pm-close': void }

/**
 * Date picker: a text field that accepts typed dates plus a calendar popup.
 *
 * A date can be typed as numbers in the order of the locale (`12/3/2026`), in the ISO form, or with the month in words
 * in any order: `3 Dec 2026`, `December 3, 2026`, `3 décembre 2026` on a French page. The popup has month and year views (click its title), side-by-side `months`, quick `presets` and Today / Clear.
 * Value is always "YYYY-MM-DD" (or "start/end" with `range`), submitted with forms.
 *
 * The value is checked wherever it came from (the attribute, a property, a preset, typed text): a date that does not
 * exist (`2026-02-31`), a range with one end only (`2026-01-10/`, open ranges are not supported) or with its end
 * before its start, a date outside `min` / `max` (both ends of a range) or one `isDateDisabled` refuses makes the field
 * invalid, and it shows the text it was given so the reader can see what to correct.
 * @attr {boolean} mobile - Native mobile pattern on phones: opens as a swipeable bottom sheet (inherits from ancestors such as `<html mobile>`; `mobile="false"` opts out).
 * @tag pm-date-picker
 * @fires pm-open - The popup opened.
 * @fires pm-close - The popup closed.
 * @example <pm-date-picker label="Due date" min="2026-01-01"></pm-date-picker>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its calendar opens and closes (default scale, from the field; a phone sheet slides up).
 */
export class PmDatePicker extends PmFormControl<PmDatePickerEvents> {
  static override componentName = 'date-picker';
  static override styles = [...PmFormControl.styles, transitionSheet, inputCss, listboxCss, sheetCss, css`
    .popup { padding: var(--pm-space-3); }
    .popup[data-sheet] { padding: calc(var(--pm-space-6) + var(--pm-space-1)) var(--pm-space-4) max(var(--pm-space-4), var(--pm-safe-bottom, 0px)); }
    .popup[data-sheet]:popover-open { display: grid; justify-items: center; }
    @layer pm.components { :where([data-pick]) { cursor: var(--_hand, pointer); } }
    .body { display: flex; gap: var(--pm-space-3); }
    .presets { display: grid; align-content: start; gap: var(--pm-space-0-5); padding-inline-end: var(--pm-space-3); border-inline-end: var(--pm-border-width, 1px) solid var(--pm-color-border); min-inline-size: 9rem; }
    .foot { color: var(--pm-color-accent-text); display: flex; justify-content: space-between; gap: var(--pm-space-2); margin-block-start: var(--pm-space-2); padding-block-start: var(--pm-space-2); border-block-start: var(--pm-border-width, 1px) solid var(--pm-color-border); }
    .foot button { --_hover-fg: var(--pm-color-accent-text-strong); font-weight: var(--pm-font-weight-medium); }
    @media (width < 40rem) { .body { flex-direction: column; } .presets { border: 0; padding: 0; grid-template-columns: repeat(auto-fill, minmax(8rem, 1fr)); } }
  `];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    mobile: { reflect: true, converter: inheritedBoolean },
    min: {}, max: {}, locale: {}, range: { type: Boolean }, placeholder: {}, isDateDisabled: { attribute: false },
    months: { type: Number, converter: endless }, presets: { type: Array }, hideFooter: { type: Boolean, attribute: 'hide-footer' },
    todayLabel: { attribute: 'today-label' }, clearLabel: { attribute: 'clear-label' }, presetsLabel: { attribute: 'presets-label' },
    open: { type: Boolean, reflect: true }, _text: { state: true },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  /** Native mobile pattern on phones; not set means as the ancestors say, `false` opts out. */
  declare mobile?: boolean | undefined;
  /** Earliest day, "YYYY-MM-DD". A date and time (`new Date().toISOString()`) is the day it has where the reader is. */
  declare min?: string | undefined;
  /** Latest day, as `min`. */
  declare max?: string | undefined;
  declare locale?: string | undefined;
  declare range: boolean;
  declare placeholder?: string | undefined;
  /** Return true for a date (`2026-03-01`) that cannot be chosen, such as a weekend or a booked day. */
  declare isDateDisabled?: ((iso: string) => boolean) | undefined;
  /** Months shown side by side in the popup (1–3). */
  declare months?: number | undefined;
  /**
   * Quick picks beside the calendar: [{ label, value }]. Values are ISO dates or relative tokens (`today`, `-7d`,
   * `+1w`, `-3m`, `-1y`, `month-start`, `month-end`, `year-start`, `year-end`), joined with "/" for ranges.
   */
  declare presets?: { label: string; value: string }[];
  /** Hide the Today / Clear footer. */
  declare hideFooter: boolean;
  /** Text of the footer's Today button (default "Today", or "Go to today" with `range`). */
  declare todayLabel?: string | undefined;
  /** Text of the footer's Clear button (default "Clear"). */
  declare clearLabel: string;
  /** Accessible name of the list of `presets` (default "Quick picks"). */
  declare presetsLabel: string;
  /** The popup is open. Setting it opens or closes it. */
  declare open: boolean;
  declare _text?: string | undefined;
  #panel = new PickerPopup();
  #escape = closeOnEscape(this);
  constructor() { super(); this.range = false; this.open = false; this.hideFooter = false; this.clearLabel = 'Clear'; this.presetsLabel = 'Quick picks'; }

  /** Resolve a preset token ("today", "-7d", "month-start", ISO…) to an ISO date. */
  static resolveDate(token: string, today = todayISO()): string | undefined {
    const t = token.trim();
    if (parseISODate(t)) return t;
    const d = parseISODate(today);
    if (!d) return undefined;
    const y = d.getUTCFullYear(); const m = d.getUTCMonth();
    if (t === 'today') return today;
    if (t === 'month-start') return toISODate(utcDay(y, m, 1));
    if (t === 'month-end') return toISODate(utcDay(y, m + 1, 0));
    if (t === 'year-start') return toISODate(utcDay(y, 0, 1));
    if (t === 'year-end') return toISODate(utcDay(y, 11, 31));
    const r = t.match(/^([+-]\d+)([dwmy])$/);
    if (!r) return undefined;
    const n = Number(r[1]);
    // A step out of every calendar ends at the first or the last day, as one out of the years of four digits does.
    const stepped = (day: Date) => toISODate(Number.isNaN(day.getTime()) ? utcDay(n < 0 ? 0 : 10_000, 0, 1) : day);
    if (r[2] === 'd' || r[2] === 'w') return stepped(new Date(d.getTime() + n * (r[2] === 'w' ? 7 : 1) * 864e5));
    const months = r[2] === 'y' ? n * 12 : n;
    const last = utcDay(y, m + months + 1, 0).getUTCDate();
    return stepped(utcDay(y, m + months, Math.min(d.getUTCDate(), last)));
  }
  #resolve(v: string) {
    const parts = v.split('/').map((p) => PmDatePicker.resolveDate(p) ?? '');
    if (parts.includes('')) return undefined;
    return this.range ? (parts.length === 2 ? parts.sort().join('/') : undefined) : parts[0];
  }
  #setValue(v: string) {
    this._text = undefined;
    if (v !== this.value) { this.value = v; this.emit('pm-change', { value: v }); }
    this.hide(true);
  }

  get #locale() { return elementLocale(this, this.locale) ?? 'en-US'; }
  /** `min` and `max` as days. */
  get #limits() { return [dayOf(this, 'min', this.min), dayOf(this, 'max', this.max)]; }
  #fmt(iso?: string) {
    const d = parseISODate(iso);
    return d ? new Intl.DateTimeFormat(this.#locale, { calendar: 'gregory', dateStyle: 'medium', timeZone: 'UTC' }).format(d) : '';
  }
  /** The value as the reader reads it; a value that is not a date (or a whole range) as it came, to be corrected. */
  get #display() {
    if (!this.value) return '';
    const ends = this.#ends();
    if (!ends) return this.value;
    return ends[1] ? `${this.#fmt(ends[0])} – ${this.#fmt(ends[1])}` : this.#fmt(ends[0]);
  }
  /** The dates of the value (one, or the two ends of a range), or undefined when it is not that. */
  #ends(): [string] | [string, string] | undefined {
    const parts = this.value.split('/');
    if (!parts.every((p) => parseISODate(p))) return undefined;
    const [a, b] = parts;
    if (this.range) return parts.length === 2 && a && b ? [a, b] : undefined;
    return parts.length === 1 && a ? [a] : undefined;
  }
  /** What is wrong with the value itself, wherever it came from: the same rules as for a date typed or picked. */
  #valueProblem(): string {
    if (!this.value) return '';
    const ends = this.#ends();
    if (!ends) return this.range && /^\d{4}-\d{2}-\d{2}\/?$/.test(this.value) && parseISODate(this.value.replace(/\/$/, '')) ? translate(this, 'Choose the end date.') : this.range ? translate(this, 'Enter a valid date range.') : translate(this, 'Enter a valid date.');
    const [a, b = a] = ends;
    if (b < a) return translate(this, 'The end date is before the start date.');
    const [min, max] = this.#limits;
    if ((min && a < min) || (max && b > max)) return translate(this, 'Choose a date between {min} and {max}.', { min: this.#fmt(min) || '…', max: this.#fmt(max) || '…' });
    if (this.isDateDisabled?.(a) || (b !== a && this.isDateDisabled?.(b))) return translate(this, 'This date cannot be chosen.');
    return '';
  }

  /** Parse "2026-12-02", the locale's numeric order (e.g. 12/2/2026, 2.12.2026) or a month in words (2 Dec 2026). */
  #parse(text: string): string | undefined {
    const iso = localDateText(text, this.#locale);
    return parseISODate(iso) ? iso : undefined;
  }

  protected override syncValidity(set?: PropertyKey) {
    const c = this.control;
    if (!c) return;
    // Typed text belongs to the value it was typed over: one that a script has just set replaces it.
    if (set === 'value') this._text = undefined;
    let msg = '';
    if (this._text !== undefined && this._text.trim() && !this.#parse(this._text)) msg = translate(this, 'Enter a valid date.');
    else msg = this.#valueProblem();
    if (msg) this.internals.setValidity({ customError: true }, msg, c);
    else if (this.required && !this.value) this.internals.setValidity({ valueMissing: true }, translate(this, 'Please choose a date.'), c);
    else this.internals.setValidity({});
  }

  #commitText() {
    if (this._text === undefined || this.range) return;
    const t = this._text.trim();
    if (!t) { if (this.value) { this.value = ''; this.emit('pm-change', { value: '' }); } this._text = undefined; return; }
    const iso = this.#parse(t);
    if (iso) {
      this._text = undefined;
      if (iso !== this.value) { this.value = iso; this.emit('pm-change', { value: iso }); }
    }
  }

  /** Open the popup. */
  show() { if (!this.off && !this.readonly) this.open = true; }
  /** Close the popup; `focus` moves focus back to the field. */
  hide(focus = false) { this.open = false; if (focus) this.control?.focus(); }
  /** Open the popup when closed, close it when open. */
  toggle() { if (this.open) this.hide(); else this.show(); }
  /**
   * Close the popup.
   * @deprecated Use `hide()`: `open` is the property that says whether the popup is open.
   */
  close(focus = false) { deprecated('pm-date-picker `close()`', '0.3.0', '`hide()`'); this.hide(focus); }

  override formResetCallback() { this._text = undefined; super.formResetCallback(); }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.#panel.update(this)) this.emit(this.open ? 'pm-open' : 'pm-close');
    if (this.open && changed.has('open')) this.updateComplete.then(() => this.renderRoot.querySelector('pm-calendar')?.renderRoot.querySelector<HTMLElement>('.pm-day[tabindex="0"]')?.focus());
  }
  override disconnectedCallback() { this.#panel.disconnect(); super.disconnectedCallback(); }

  #onCal(e: CustomEvent<{ value: string }>) {
    e.stopPropagation();
    this.value = e.detail.value;
    this._text = undefined;
    this.emit('pm-change', { value: this.value });
    if (!this.range || /\/\d/.test(this.value)) this.hide(true);
  }

  #popup() {
    const presets = (this.presets ?? []).map((p) => ({ ...p, iso: this.#resolve(p.value) ?? '' })).filter((p) => p.iso);
    const today = todayISO();
    const [min, max] = this.#limits;
    const todayOk = !((min && today < min) || (max && today > max) || this.isDateDisabled?.(today));
    return html`<div class="body">
        ${presets.length ? html`<div class="presets" role="group" aria-label=${defaultMessage(this, 'presets-label', this.presetsLabel, 'Quick picks')}>${presets.map((p) => html`<button type="button" class="pm-listbox-btn"
          aria-pressed=${p.iso === this.value ? 'true' : 'false'} @click=${() => this.#setValue(p.iso)}>${p.label}</button>`)}</div>` : nothing}
        <div>
          <pm-calendar .value=${this.value} .min=${min} .max=${max} .locale=${this.locale} .range=${this.range} .months=${this.months ?? 1}
            .isDateDisabled=${this.isDateDisabled} @pm-change=${this.#onCal}></pm-calendar>
          ${this.hideFooter ? nothing : html`<div class="foot">
            <button type="button" class="pm-listbox-btn" ?disabled=${!todayOk} @click=${() => {
              if (this.range) this.renderRoot.querySelector('pm-calendar')?.showDate(today);
              else this.#setValue(today);
            }}>${this.todayLabel ?? (this.range ? translate(this, 'Go to today') : translate(this, 'Today'))}</button>
            <button type="button" class="pm-listbox-btn" ?disabled=${!this.value} @click=${() => this.#setValue('')}>${defaultMessage(this, 'clear-label', this.clearLabel, 'Clear')}</button>
          </div>`}
        </div>
      </div>`;
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // Typed text belongs to the value it was typed over: a value set from outside (or a form reset) replaces it.
    if (changed.has('value')) this._text = undefined;
    if (this.open && (this.off || this.readonly)) this.open = false;
  }

  override render() {
    const displayed = this._text ?? this.#display;
    return this.field(html`<div class="pm-input-group" @keydown=${this.#escape}>
        <input data-control part="control" class="pm-input" id=${this.controlId} type="text" autocomplete="off"
          value=${isServer ? displayed : nothing}
          placeholder=${ifDefined(this.placeholder)}
          data-size=${ifDefined(this.size)} ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly} ?data-pick=${this.range}
          @beforeinput=${(e: InputEvent) => { if (this.range) e.preventDefault(); }}
          aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(this.describedBy())} role="combobox" aria-haspopup="dialog" aria-expanded=${this.open ? 'true' : 'false'}
          @input=${(e: On<HTMLInputElement>) => { if (this.range) this.requestUpdate(); else this._text = e.currentTarget.value; }} @change=${() => this.#commitText()} @blur=${() => { this.#commitText(); this.onBlur(); }}
          @click=${() => { if (this.range) this.show(); }}
          @keydown=${(e: KeyboardEvent) => { if (e.key === 'ArrowDown' && e.altKey || e.key === 'ArrowDown' && this.range) { e.preventDefault(); this.show(); } else if (e.key === 'Enter') this.#commitText(); }} />
        <span class="pm-input-actions"><button type="button" class="pm-input-action" part="trigger" aria-label=${translate(this, 'Choose date')} ?disabled=${this.off || this.readonly}
          @click=${() => this.toggle()}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5" width="17" height="15" rx="2"/><path d="M3.5 10h17M8 3v4M16 3v4"/></svg>
        </button></span>
      </div>
      <div class="pm-listbox-popup popup" popover="manual" part="popup" role="dialog" aria-modal="false" aria-label=${this.label ? translate(this, 'Choose {label}', { label: this.label }) : translate(this, 'Choose date')}
        @keydown=${this.#escape}
        @focusout=${(e: FocusEvent) => this.#panel.focusOut(this, e)}>
        ${this.open ? this.#popup() : nothing}
      </div>`, displayed);
  }
}

defineElement('pm-date-picker', PmDatePicker);

declare global {
  interface HTMLElementTagNameMap {
    'pm-date-picker': PmDatePicker;
  }
}
