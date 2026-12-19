import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { defineElement } from '../base';
import { deprecated } from '../deprecate';
import { attachBelow, hidePopup, showPopup } from '../floating';
import { enableSheetDrag } from '../sheet';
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
/** Parse "14:30", "2:30 pm", "1430", "9" into "HH:MM" (24 h), or undefined. */
export function parseTime(text: string): string | undefined {
  const t = text.trim().toLowerCase().replace(/\./g, '');
  const m = t.match(/^(\d{1,2})(?::?(\d{2}))?\s*([ap])?m?$/);
  if (!m) return undefined;
  let h = +m[1]!; const min = m[2] ? +m[2] : 0;
  if (m[3]) { if (h < 1 || h > 12) return undefined; h = (h % 12) + (m[3] === 'p' ? 12 : 0); }
  if (h > 23 || min > 59) return undefined;
  return `${pad(h)}:${pad(min)}`;
}

/** `pm-input` is `never`: the value changes when a choice is made, which is `pm-change`. */
export interface PmTimePickerEvents extends PmFormControlEvents { 'pm-input': never; 'pm-open': void; 'pm-close': void }

/**
 * Time picker: type a time ("14:30", "2:30 pm") or pick hours and minutes from a popup.
 *
 * 12/24-hour display follows the locale (override with `hour-cycle`).
 * Value is always "HH:MM" (24 h) and is submitted with forms. Columns are listboxes: ↑/↓ move, Enter picks, ←/→
 * switch column, Esc closes.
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
    .pm-input-group > .pm-input { padding-inline-end: var(--pm-control-height-md); }
    .trigger { position: absolute; inset-inline-end: var(--pm-space-1); }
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
  /** Earliest time, "HH:MM". */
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
  #detach?: (() => void) | undefined;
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
  #fmt(v?: string) {
    // The parsed form: a value such as "9" or "2:30 pm" is a time too, just not written as HH:MM.
    const time = v ? parseTime(v) : undefined;
    if (!time) return '';
    const [h, m] = time.split(':').map(Number) as [number, number];
    return new Intl.DateTimeFormat(this.#locale, { hour: 'numeric', minute: '2-digit', hour12: this.#h12, timeZone: 'UTC' }).format(new Date(Date.UTC(2000, 0, 1, h, m)));
  }
  /** Outside `min` and `max`. Compared as HH:MM: `9` is 09:00, after `08:30`. */
  #out(v: string) {
    const [time, min, max] = [v, this.min, this.max].map((t) => (t ? parseTime(t) : undefined));
    return !!time && ((!!min && time < min) || (!!max && time > max));
  }

  protected override syncValidity() {
    const c = this.control;
    if (!c) return;
    let msg = '';
    if (this.error) msg = this.error;
    else if (this._text !== undefined && this._text.trim() && !parseTime(this._text)) msg = translate(this, 'Enter a valid time.');
    else if (this.value && this.#out(this.value)) msg = translate(this, 'Choose a time between {min} and {max}.', { min: this.#fmt(this.min) || '…', max: this.#fmt(this.max) || '…' });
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
    const v = parseTime(t);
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

  #shown = false;
  /** The popup opened or closed: tell the page once per change. */
  #announce() {
    if (this.open === this.#shown) return;
    this.#shown = this.open;
    this.emit(this.open ? 'pm-open' : 'pm-close', undefined, { cancelable: false });
  }

  override formResetCallback() { this._text = undefined; super.formResetCallback(); }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    const popup = this.renderRoot.querySelector<HTMLElement>('.popup');
    const anchor = this.renderRoot.querySelector<HTMLElement>('.pm-input-group');
    if (!popup || !anchor) return;
    if (this.open) {
      showPopup(popup);
      if (!this.#detach) {
        const off = attachBelow(popup, anchor, { matchWidth: false, sheet: true });
        const drag = enableSheetDrag(popup, () => this.hide(true));
        this.#detach = () => { off(); drag(); };
      }
      if (changed.has('open')) this.updateComplete.then(() => {
        for (const col of this.renderRoot.querySelectorAll<HTMLElement>('.pm-time-col')) col.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'center' });
        this.renderRoot.querySelector<HTMLElement>('.pm-time-col [tabindex="0"]')?.focus({ preventScroll: true });
      });
    } else { this.#detach?.(); this.#detach = undefined; hidePopup(popup); }
    this.#announce();
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#detach?.(); }

  /** Current parts, defaulting to now rounded to the step. */
  #parts() {
    let v = this.value ? parseTime(this.value) : undefined;
    if (!v) { const n = new Date(); v = `${pad(n.getHours())}:${pad(Math.floor(n.getMinutes() / this.step) * this.step % 60)}`; }
    const [h, m] = v.split(':').map(Number) as [number, number];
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

  #colKey(e: KeyboardEvent) {
    const col = e.currentTarget as HTMLElement;
    const opts = [...col.querySelectorAll<HTMLElement>('[role="option"]:not([aria-disabled="true"])')];
    const i = opts.indexOf(((this.renderRoot as ShadowRoot).activeElement as HTMLElement | null) ?? (e.target as HTMLElement));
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
      (e.target as HTMLElement).click();
      if (e.key === 'Enter') this.hide(true);
    }
  }

  #popup() {
    const { h, m } = this.#parts();
    const h12 = this.#h12;
    const hours = h12 ? [12, ...Array.from({ length: 11 }, (_, i) => i + 1)] : Array.from({ length: 24 }, (_, i) => i);
    const step = Math.min(60, Math.max(1, Math.floor(this.step) || 5));
    const mins = Array.from({ length: Math.ceil(60 / step) }, (_, i) => i * step);
    if (!mins.includes(m)) { mins.push(m); mins.sort((a, b) => a - b); }
    const pm = h >= 12;
    const selH = h12 ? (h % 12 || 12) : h;
    const toH24 = (hh: number) => (h12 ? (hh % 12) + (pm ? 12 : 0) : hh);
    const hourDisabled = (hh: number) => { const H = toH24(hh); return (!!this.min && `${pad(H)}:59` < this.min) || (!!this.max && `${pad(H)}:00` > this.max); };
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
    return this.field(html`<div class="pm-input-group">
        <input data-control part="control" class="pm-input" id=${this.controlId} type="text" autocomplete="off" inputmode="numeric"
          placeholder=${ifDefined(this.placeholder ?? (this.#h12 ? 'h:mm AM' : 'hh:mm'))}
          data-size=${ifDefined(this.size)} ?required=${this.required} ?disabled=${this.off} ?readonly=${this.readonly}
          aria-invalid=${this.showInvalid ? 'true' : nothing} aria-describedby=${ifDefined(this.describedBy())} role="combobox" aria-haspopup="listbox" aria-expanded=${this.open ? 'true' : 'false'}
          @input=${(e: Event) => { this._text = (e.target as HTMLInputElement).value; }} @change=${() => this.#commitText()} @blur=${() => { this.#commitText(); this.onBlur(); }}
          @keydown=${(e: KeyboardEvent) => { if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); this.show(); } else if (e.key === 'Enter') this.#commitText(); }} />
        <button type="button" class="pm-input-action trigger" part="trigger" aria-label=${translate(this, 'Choose time')} ?disabled=${this.off || this.readonly}
          @click=${() => this.toggle()}>
          <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></svg>
        </button>
      </div>
      <div class="pm-listbox-popup popup" popover="manual" part="popup" role="dialog" aria-label=${this.label ? translate(this, 'Choose {label}', { label: this.label }) : translate(this, 'Choose time')}
        @keydown=${(e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.hide(true); } }}
        @focusout=${(e: FocusEvent) => { const t = e.relatedTarget as Node | null; if (t && (this.renderRoot.contains(t) || this.contains(t))) return; requestAnimationFrame(() => { if ((this.getRootNode() as Document | ShadowRoot).activeElement !== this) this.hide(); }); }}>
        ${this.open ? this.#popup() : nothing}
      </div>`, this._text ?? this.#fmt(this.value));
  }
}

defineElement('pm-time-picker', PmTimePicker);

declare global {
  interface HTMLElementTagNameMap {
    'pm-time-picker': PmTimePicker;
  }
}
