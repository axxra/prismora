import type { On } from '../listener';
import { localTimeText } from '../local-date';
import { msg as translate } from '../messages';
import { css, html, isServer, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineElement } from '../base';
import { deprecated } from '../deprecate';
import { closeOnEscape, PickerPopup } from '../picker-popup';
import { transitionSheet } from '../transition-sheet';
import sheetCss from '../styles/sheet';
import inputCss from '../styles/input';
import listboxCss from '../styles/listbox';
import timePickerCss from '../styles/time-picker';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import { elementLocale } from '../locale';
import { inheritedBoolean } from '../attribute-properties';
import type { TransitionName } from '../transition';

const pad = (n: number) => String(n).padStart(2, '0');
/** Parse "14:30", "2:30 pm", "1430", "14 h 30", "9" or, as a database writes it, "14:30:00" into "HH:MM" (24 h), or undefined. */
export function parseTime(text: string): string | undefined {
  const t = text.toLowerCase().replace(/^(\s*\d+:\d+):[0-5]\d\.?\d*/, '$1').replace(/[\s.]/g, '');
  const m = t.match(/^(\d{1,2})(?:[:h]?(\d{2})|h)?(?:([ap])m?)?$/);
  if (!m) return undefined;
  let h = Number(m[1]); const min = m[2] ? +m[2] : 0;
  if (m[3]) { if (h > 12) return undefined; h = (h % 12) + (m[3] === 'p' ? 12 : 0); }
  if (h > 23 || min > 59) return undefined;
  return `${pad(h)}:${pad(min)}`;
}

/** `pm-input` is `never`: the value changes when a choice is made, which is `pm-change`. */
export interface PmTimePickerEvents extends PmFormControlEvents { 'pm-input': never; 'pm-open': void; 'pm-close': void }

/**
 * Time picker: type a time ("14:30", "2:30 pm") or pick hours and minutes from a popup.
 *
 * 12/24-hour display follows the locale (override with `hour-cycle`), and a time can be typed as the field writes it in
 * any language ("2:30 p. m.", "14 h 30", "오후 2:30").
 * A chosen or typed value is always "HH:MM" (24 h) and is submitted with forms. A value with seconds ("14:30:00") is a
 * time too; one that is no time makes the field invalid, and it shows the text it was given, to be corrected. Columns
 * are listboxes: ↑/↓ move, Enter picks, ←/→ switch column, Esc closes.
 * @attr {boolean} mobile - Native mobile pattern on phones: opens as a swipeable bottom sheet (inherits from ancestors such as `<html mobile>`; `mobile="false"` opts out).
 * @tag pm-time-picker
 * @fires pm-open - The popup opened.
 * @fires pm-close - The popup closed.
 * @example <pm-time-picker label="Start time" value="09:30" step="15"></pm-time-picker>
 * @attr {'none' | 'fade' | 'scale' | 'slide-up' | 'slide-down' | 'slide-start' | 'slide-end' | 'expand' | 'custom'} transition - How its list opens and closes (default scale, from the field; a phone sheet slides up).
 */
export class PmTimePicker extends PmFormControl<PmTimePickerEvents> {
  static override componentName = 'time-picker';
  static override styles = [...PmFormControl.styles, transitionSheet, inputCss, listboxCss, sheetCss, timePickerCss, css`
    .popup { padding: var(--pm-space-2); }
    .popup[data-sheet] { padding: calc(var(--pm-space-6) + var(--pm-space-1)) var(--pm-space-4) max(var(--pm-space-4), var(--pm-safe-bottom, 0px)); }
    .popup[data-sheet]:popover-open { display: grid; justify-items: center; }
  `];
  static override properties: PropertyDeclarations = { transition: { reflect: true },
    mobile: { reflect: true, converter: inheritedBoolean },
    min: {}, max: {}, step: { type: Number }, locale: {}, hourCycle: { attribute: 'hour-cycle' }, placeholder: {},
    open: { type: Boolean, reflect: true }, _text: { state: true },
  };
  /** How its popup opens and closes: the `transition` attribute. */
  declare transition?: TransitionName | undefined;
  /** Native mobile pattern on phones; not set means as the ancestors say, `false` opts out. */
  declare mobile?: boolean | undefined;
  /** Earliest time, "HH:MM". Later than `max` it is a range over midnight: `min="22:00" max="06:00"` is a night. */
  declare min?: string | undefined;
  /** Latest time, "HH:MM". */
  declare max?: string | undefined;
  /** Minute step in the popup (1–60). Typed values may be any minute. */
  declare step: number;
  declare locale?: string | undefined;
  /** Force 12- or 24-hour display. */
  declare hourCycle?: '12' | '24' | undefined;
  declare placeholder?: string | undefined;
  /** The popup is open. Setting it opens or closes it. */
  declare open: boolean;
  declare _text?: string | undefined;
  #panel = new PickerPopup();
  #escape = closeOnEscape(this);
  constructor() { super(); this.step = 5; this.open = false; }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // Typed text belongs to the value it was typed over: a value set from outside (or a form reset) replaces it.
    if (changed.has('value')) this._text = undefined;
    if (this.open && (this.off || this.readonly)) this.open = false;
  }

  get #locale() { return elementLocale(this, this.locale) ?? 'en-US'; }
  get #h12() {
    if (this.hourCycle) return this.hourCycle === '12';
    return new Intl.DateTimeFormat(this.#locale, { hour: 'numeric' }).resolvedOptions().hour12 ?? false;
  }
  get #format() { return new Intl.DateTimeFormat(this.#locale, { hour: 'numeric', minute: '2-digit', hour12: this.#h12, timeZone: 'UTC' }); }
  #fmt(v?: string) {
    // The parsed form: a value such as "9" or "2:30 pm" is a time too, just not written as HH:MM.
    const time = v ? parseTime(v) : undefined;
    return time ? this.#format.format(Date.parse(`2000-01-01T${time}Z`)) : '';
  }
  /** How a time is written in this language: "h:mm AM", "hh:mm", "午前h:mm". */
  get #example() {
    const parts = { hour: this.#h12 ? 'h' : 'hh', minute: 'mm' };
    return this.#format.formatToParts(0).map(({ type, value }) => (type === 'hour' || type === 'minute' ? parts[type] : value)).join('').replace(/\s/g, ' ');
  }
  /**
   * Whether no time from `from` to `to` ("HH:MM") is one that `min` and `max` allow. With a `min` after `max` they go
   * over midnight, as in a native time field.
   */
  #out(from: string, to = from) {
    const [min, max] = [this.min, this.max].map((t) => (t ? parseTime(t) : undefined));
    const early = !!min && to < min;
    const late = !!max && from > max;
    return min && max && min > max ? early && late : early || late;
  }

  protected override syncValidity(set?: PropertyKey) {
    const c = this.control;
    if (!c) return;
    // Typed text belongs to the value it was typed over: one that a script has just set replaces it.
    if (set === 'value') this._text = undefined;
    let msg = '';
    const time = parseTime(this.value);
    if ((this._text?.trim() && !parseTime(localTimeText(this._text, this.#locale))) || (this.value && !time)) msg = translate(this, 'Enter a valid time.');
    else if (time && this.#out(time)) msg = translate(this, 'Choose a time between {min} and {max}.', { min: this.#fmt(this.min) || '…', max: this.#fmt(this.max) || '…' });
    if (msg) this.internals.setValidity({ customError: true }, msg, c);
    else if (this.required && !this.value) this.internals.setValidity({ valueMissing: true }, translate(this, 'Please choose a time.'), c);
    else this.internals.setValidity({});
  }

  #set(v: string) {
    this._text = undefined;
    if (v !== this.value) { this.value = v; this.emit('pm-change', { value: v }); }
  }
  #commitText() {
    if (this._text === undefined) return;
    const t = this._text.trim();
    if (!t) { this._text = undefined; if (this.value) this.#set(''); return; }
    const v = parseTime(localTimeText(t, this.#locale));
    if (v) this.#set(v);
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
  close(focus = false) { deprecated('pm-time-picker `close()`', '0.3.0', '`hide()`'); this.hide(focus); }

  override formResetCallback() { this._text = undefined; super.formResetCallback(); }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (this.#panel.update(this)) this.emit(this.open ? 'pm-open' : 'pm-close');
    if (this.open && changed.has('open')) this.updateComplete.then(() => {
      for (const col of this.renderRoot.querySelectorAll<HTMLElement>('.pm-time-col')) col.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
      this.renderRoot.querySelector<HTMLElement>('.pm-time-col [tabindex="0"]')?.focus({ preventScroll: true });
    });
  }
  override disconnectedCallback() { this.#panel.disconnect(); super.disconnectedCallback(); }

  get #step() { return Math.min(60, Math.max(1, Math.floor(this.step) || 5)); }
  /** Current parts, defaulting to now rounded to the step. */
  #parts() {
    let v = parseTime(this.value);
    if (!v) { const n = new Date(); v = `${pad(n.getHours())}:${pad(n.getMinutes() - n.getMinutes() % this.#step)}`; }
    const [h = 0, m = 0] = v.split(':').map(Number);
    return { h, m };
  }
  #pick(kind: 'h' | 'm' | 'p', n: number) {
    const { h, m } = this.#parts();
    let nh = h; let nm = m;
    if (kind === 'h') nh = this.#h12 ? (n % 12) + (h >= 12 ? 12 : 0) : n;
    else if (kind === 'm') nm = n;
    else nh = (h % 12) + (n ? 12 : 0);
    this.#set(`${pad(nh)}:${pad(nm)}`);
  }

  #colKey(e: On<HTMLElement, KeyboardEvent>) {
    const col = e.currentTarget;
    const opts = [...col.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])')];
    const at = this.shadowRoot?.activeElement ?? e.target;
    const i = opts.findIndex((o) => o === at);
    const cols = [...this.renderRoot.querySelectorAll<HTMLElement>('.pm-time-col')];
    const ci = cols.indexOf(col);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const focusIn = (el?: HTMLElement) => { if (!el) return; for (const o of col.querySelectorAll<HTMLElement>('[role="option"]')) o.tabIndex = -1; el.tabIndex = 0; el.focus(); el.scrollIntoView({ block: 'nearest' }); };
    if (e.key === 'ArrowDown') { e.preventDefault(); focusIn(opts[Math.min(opts.length - 1, i + 1)]); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); focusIn(opts[Math.max(0, i - 1)]); }
    else if (e.key === 'Home') { e.preventDefault(); focusIn(opts[0]); }
    else if (e.key === 'End') { e.preventDefault(); focusIn(opts[opts.length - 1]); }
    else if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') {
      e.preventDefault();
      const next = cols[ci + ((e.key === 'ArrowRight') !== rtl ? 1 : -1)];
      (next?.querySelector<HTMLElement>('[tabindex="0"]') ?? next?.querySelector<HTMLElement>('[role="option"]'))?.focus();
    } else if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      if (e.target instanceof HTMLElement) e.target.click();
      if (e.key === 'Enter') this.hide(true);
    }
  }

  #popup() {
    const { h, m } = this.#parts();
    const h12 = this.#h12;
    const hours = h12 ? [12, ...Array.from({ length: 11 }, (_, i) => i + 1)] : Array.from({ length: 24 }, (_, i) => i);
    const step = this.#step;
    const mins = Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step);
    if (!mins.includes(m)) { mins.push(m); mins.sort((a, b) => a - b); }
    const pm = h >= 12;
    const selH = h12 ? (h % 12 || 12) : h;
    const toH24 = (hh: number) => (h12 ? (hh % 12) + (pm ? 12 : 0) : hh);
    const hourDisabled = (hh: number) => { const H = pad(toH24(hh)); return this.#out(`${H}:00`, `${H}:59`); };
    const minDisabled = (mm: number) => this.#out(`${pad(h)}:${pad(mm)}`);
    const dp = new Intl.DateTimeFormat(this.#locale, { hour: 'numeric', hour12: true, timeZone: 'UTC' });
    const dayPeriod = (H: number) => dp.formatToParts(new Date(Date.UTC(2000, 0, 1, H))).find((p) => p.type === 'dayPeriod')?.value ?? (H < 12 ? 'AM' : 'PM');
    const col = (label: string, items: { n: number; text: string; sel: boolean; dis: boolean }[], kind: 'h' | 'm' | 'p') => html`<div class="pm-time-col" role="listbox" aria-label=${label} @keydown=${this.#colKey}>
      ${items.map((it) => html`<div role="option" class="pm-option" tabindex=${it.sel ? 0 : -1} aria-selected=${it.sel ? 'true' : 'false'} aria-disabled=${it.dis ? 'true' : nothing}
        @click=${() => { if (!it.dis) this.#pick(kind, it.n); }}>${it.text}</div>`)}
    </div>`;
    return html`<div class="pm-time-cols">
      ${col(translate(this, 'Hours'), hours.map((hh) => ({ n: hh, text: h12 ? String(hh) : pad(hh), sel: hh === selH, dis: hourDisabled(hh) })), 'h')}
      ${col(translate(this, 'Minutes'), mins.map((mm) => ({ n: mm, text: pad(mm), sel: mm === m, dis: minDisabled(mm) })), 'm')}
      ${h12 ? col(translate(this, 'AM or PM'), [0, 1].map((p) => ({ n: p, text: dayPeriod(p ? 13 : 1), sel: p === (pm ? 1 : 0), dis: false })), 'p') : nothing}
    </div>`;
  }

  override render() {
    // A value that is no time is shown as it came, to be corrected.
    const displayed = this._text ?? (this.#fmt(this.value) || this.value);
    return this.field(html`<div class="pm-input-group" @keydown=${this.#escape}>
        <input data-control part="control" class="pm-input" id=${this.controlId} type="text" autocomplete="off" inputmode="numeric"
          value=${isServer ? displayed : nothing}
          placeholder=${this.placeholder ?? this.#example}
          data-size=${ifDefined(this.size)} ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly}
          aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(this.describedBy())} role="combobox" aria-haspopup="listbox" aria-expanded=${this.open ? 'true' : 'false'}
          @input=${(e: On<HTMLInputElement>) => { this._text = e.currentTarget.value; }} @change=${() => this.#commitText()} @blur=${() => { this.#commitText(); this.onBlur(); }}
          @keydown=${(e: KeyboardEvent) => { if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); this.show(); } else if (e.key === 'Enter') this.#commitText(); }} />
        <span class="pm-input-actions"><button type="button" class="pm-input-action" part="trigger" aria-label=${translate(this, 'Choose time')} ?disabled=${this.off || this.readonly}
          @click=${() => this.toggle()}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
        </button></span>
      </div>
      <div class="pm-listbox-popup popup" popover="manual" part="popup" role="dialog" aria-label=${this.label ? translate(this, 'Choose {label}', { label: this.label }) : translate(this, 'Choose time')}
        @keydown=${this.#escape}
        @focusout=${(e: FocusEvent) => this.#panel.focusOut(this, e)}>
        ${this.open ? this.#popup() : nothing}
      </div>`, displayed);
  }
}

defineElement('pm-time-picker', PmTimePicker);

declare global {
  interface HTMLElementTagNameMap {
    'pm-time-picker': PmTimePicker;
  }
}
