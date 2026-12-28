import { held } from '../composing';
import { endless } from '../attribute-properties';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement } from '../base';
import { defineShadow as defineElement } from '../register';
import calendarCss from '../styles/calendar';
import { dayOf } from '../local-date';
import { msg } from '../messages';
import { elementLocale } from '../locale';
import { arrowIcon, lineIcon } from '../named-icon';
import { AFTER, BEFORE } from '../shapes';
import { usable } from '../warn';

/* Plain calendar dates ("YYYY-MM-DD") as UTC-midnight Dates: no timezone drift. */
/** Midnight UTC of a day; a month or a day past the end counts on. `Date.UTC()` takes the years 0 to 99 for 1900 to 1999. */
export const utcDay = (year: number, month: number, day: number): Date => new Date(new Date(0).setUTCFullYear(year, month, day));
/** The first and the last day that have a date of ten letters, and so the ends of every calendar. */
const FIRST = '0001-01-01';
const LAST = '9999-12-31';
export const parseISODate = (s?: string | null): Date | undefined => {
  // No date: the month before the first one, which no day is in.
  const [, year = 0, month = 0, day = 0] = (s?.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/) ?? []).map(Number);
  const d = utcDay(year, month - 1, day);
  return d.getUTCMonth() === month - 1 ? d : undefined;
};
/** The date of a day that the calendar wrote itself. */
const dateOf = (iso: string): Date => new Date(iso);
/** A day before the year 1 or after 9999 is the first or the last one that can be written. */
export const toISODate = (d: Date) => {
  const year = d.getUTCFullYear();
  return year < 1 ? FIRST : year > 9999 ? LAST : d.toISOString().slice(0, 10);
};
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const addMonths = (d: Date, n: number) => {
  const r = utcDay(d.getUTCFullYear(), d.getUTCMonth() + n, 1);
  const last = utcDay(r.getUTCFullYear(), r.getUTCMonth() + 1, 0).getUTCDate();
  r.setUTCDate(Math.min(d.getUTCDate(), last));
  return r;
};
export const todayISO = () => { const n = new Date(); return toISODate(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))); };

/** First day of week for a locale (0 = Sunday … 6), via Intl.Locale weekInfo when available. */
export function firstDayOf(locale: string): number {
  try {
    const l: Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } } = new Intl.Locale(locale);
    const info = l.getWeekInfo?.() ?? l.weekInfo;
    if (info) return info.firstDay % 7;
  } catch { /* fall through */ }
  return /^en-(US|CA)|^(ja|ko|zh-TW|he|pt-BR)/.test(locale) ? 0 : 1;
}

export interface PmCalendarEvents { 'pm-change': { value: string } }

/**
 * Calendar (WAI-ARIA date grid) with month and year views: click the title to jump to a month, then to a year.
 *
 * Single date or `range` selection, `months="2"` side by side, min/max, disabled dates, locale-aware week start and
 * names. Keys: arrows move by day/week, PgUp/PgDn month (+Shift year), Home/End week edges, Enter/Space select; in
 * month/year views arrows move, Enter picks, Esc goes back. A setting that it cannot use (`first-day="9"`, a `min` that
 * is no date) is its default, and the console says so.
 * @tag pm-calendar
 * @fires pm-change - Selection changed. `detail.value` is "YYYY-MM-DD", or "start/end" with `range`.
 * @example <pm-calendar value="2026-12-02"></pm-calendar>
 */
export class PmCalendar extends PmElement<PmCalendarEvents> {
  static override componentName = 'calendar';
  static override styles = [...PmElement.styles, calendarCss, css`:host { display: inline-block; max-inline-size: 100%; } .nav { display: flex; gap: var(--pm-space-0-5); }
    .months { display: flex; gap: var(--pm-space-5); align-items: start; flex-wrap: wrap; }
    .month { display: grid; gap: var(--pm-space-1); }
    .month-name { text-align: center; font-weight: var(--pm-font-weight-semibold); text-transform: capitalize; block-size: var(--pm-space-8); display: grid; place-items: center; }`];
  static override properties: PropertyDeclarations = { prevLabel: { attribute: 'prev-label' }, nextLabel: { attribute: 'next-label' },
    value: { reflect: true }, min: {}, max: {}, locale: {}, range: { type: Boolean }, firstDay: { type: Number, attribute: 'first-day' },
    months: { type: Number, converter: endless }, view: { reflect: true },
    isDateDisabled: { attribute: false }, _focus: { state: true }, _hover: { state: true }, _anchor: { state: true }, _start: { state: true },
  };
  /** "YYYY-MM-DD", or "YYYY-MM-DD/YYYY-MM-DD" with `range`. */
  declare value: string;
  /** Name of the previous-month button (default "Previous month"), for another language. */
  declare prevLabel?: string | undefined;
  /** Name of the next-month button (default "Next month"). */
  declare nextLabel?: string | undefined;
  /** Earliest day, "YYYY-MM-DD". A date and time (`new Date().toISOString()`) is the day it has where the reader is. */
  declare min?: string | undefined;
  /** Latest day, as `min`. */
  declare max?: string | undefined;
  /** BCP 47 locale for names and week start (defaults to the document language). */
  declare locale?: string | undefined;
  declare range: boolean;
  /** Override the locale's first day of the week (0 = Sunday to 6 = Saturday). */
  declare firstDay?: number | undefined;
  /** Number of months shown side by side (1–3). */
  declare months: number;
  /** Current view: day grid, month picker or year picker. */
  declare view: 'days' | 'months' | 'years';
  /** Return true to disable a date (e.g. weekends, booked days). */
  declare isDateDisabled?: ((iso: string) => boolean) | undefined;
  declare _focus: string;
  declare _hover?: string | undefined;
  declare _anchor?: string | undefined;
  /** First visible month ("YYYY-MM-01"). */
  declare _start: string;

  constructor() { super(); this.value = ''; this.range = false; this._focus = ''; this._start = ''; this.months = 1; this.view = 'days'; }

  get #locale() { return elementLocale(this, this.locale) ?? 'en-US'; }
  get #range(): [(string | undefined)?, (string | undefined)?] { const [a, b] = this.value.split('/'); return [a || undefined, b || undefined]; }
  get #count() { return Math.min(3, Math.floor(usable(this, 'months', this.months, this.months >= 1) ?? 1)); }
  get #min() { return dayOf(this, 'min', this.min) ?? FIRST; }
  get #max() { return dayOf(this, 'max', this.max) ?? LAST; }
  get #weekStart() {
    const day = this.firstDay;
    return usable(this, 'first-day', day, day === undefined || [0, 1, 2, 3, 4, 5, 6].includes(day)) ?? firstDayOf(this.#locale);
  }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('view')) usable(this, 'view', this.view, ['days', 'months', 'years'].includes(this.view));
    // A first click waits for the second one as long as the value is that click's: a value set by the app begins anew.
    if (changed.has('value') && this.value !== `${this._anchor}/`) this._anchor = undefined;
    if (!this._focus || (changed.has('value') && this.value && !this.renderRoot.querySelector(':focus'))) {
      const first = parseISODate(this.range ? this.#range[0] : this.value);
      this._focus = this.#clamp(first ? toISODate(first) : todayISO());
    }
    // Keep the focused date inside the visible months.
    const f = this._focus.slice(0, 7) + '-01';
    const last = this._start ? toISODate(addMonths(dateOf(this._start), this.#count - 1)) : '';
    if (!this._start || f < this._start) this._start = f;
    else if (f > last) this._start = toISODate(addMonths(dateOf(f), -(this.#count - 1)));
    // The last month there is stands last.
    const latest = toISODate(addMonths(dateOf(`${LAST.slice(0, 7)}-01`), 1 - this.#count));
    if (this._start > latest) this._start = latest;
  }

  #clamp(iso: string) {
    const [min, max] = [this.#min, this.#max];
    return iso < min ? min : iso > max ? max : iso;
  }
  #disabled(iso: string) { return this.#clamp(iso) !== iso || !!this.isDateDisabled?.(iso); }

  /** Show the month containing this date. */
  showDate(iso: string) { const day = parseISODate(iso); if (day) { this._focus = this.#clamp(toISODate(day)); this._start = ''; } }

  #focusSel(sel: string) { this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(sel)?.focus()); }

  #moveFocus(d: Date) {
    this._focus = this.#clamp(toISODate(d));
    this.#focusSel('.pm-day[tabindex="0"]');
  }

  #shift(months: number) {
    const s = addMonths(dateOf(this._start), months);
    this._start = toISODate(s);
    const f = addMonths(dateOf(this._focus), months);
    this._focus = this.#clamp(toISODate(f));
  }

  #origin = '';
  #setView(v: 'days' | 'months' | 'years') {
    if (this.view === 'days' && v !== 'days') this.#origin = this._focus;
    this.view = v;
    this.#focusSel(v === 'days' ? '.pm-day[tabindex="0"]' : '.pm-calendar-cell[tabindex="0"]');
  }

  /** The day a double click began on. A day of the next month turns the page, and the second press comes to another day. */
  #pressed?: string;
  #press(iso: string, count: number) {
    if (count < 2) this.#pressed = iso;
    if (iso === this.#pressed) this.#select(iso);
  }

  #select(iso: string) {
    if (this.#disabled(iso)) return;
    this._focus = iso;
    if (this.range) {
      if (!this._anchor) { this._anchor = iso; this.value = `${iso}/`; return; }
      this.value = [this._anchor, iso].sort().join('/');
      this._anchor = undefined;
    } else {
      if (this.value === iso) return;
      this.value = iso;
    }
    this.emit('pm-change', { value: this.value });
  }

  #onKey(e: KeyboardEvent) {
    if (held(e)) return;
    const d = dateOf(this._focus);
    const rtl = getComputedStyle(this).direction === 'rtl';
    const dow = (d.getUTCDay() - this.#weekStart + 7) % 7;
    const map: Record<string, () => Date> = {
      ArrowRight: () => addDays(d, rtl ? -1 : 1), ArrowLeft: () => addDays(d, rtl ? 1 : -1),
      ArrowDown: () => addDays(d, 7), ArrowUp: () => addDays(d, -7),
      Home: () => addDays(d, -dow), End: () => addDays(d, 6 - dow),
      PageUp: () => addMonths(d, e.shiftKey ? -12 : -1), PageDown: () => addMonths(d, e.shiftKey ? 12 : 1),
    };
    const to = map[e.key];
    if (to) { e.preventDefault(); this.#moveFocus(to()); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.#select(this._focus); }
  }

  /** Keyboard for the 3×4 month/year pickers. */
  #onPickerKey(e: KeyboardEvent) {
    const rtl = getComputedStyle(this).direction === 'rtl';
    const yearView = this.view === 'years';
    const steps: Record<string, number> = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 3, ArrowUp: -3, PageDown: yearView ? 10 : 12, PageUp: yearView ? -10 : -12 };
    const step = steps[e.key];
    const d = dateOf(this._focus);
    if (step) {
      e.preventDefault();
      this._focus = this.#clamp(toISODate(addMonths(d, step * (yearView ? 12 : 1))));
      this.#focusSel('.pm-calendar-cell[tabindex="0"]');
    } else if (e.key === 'Escape' && this.view !== 'days') {
      e.preventDefault(); e.stopPropagation();
      if (this.view === 'months' && this.#origin) { this._focus = this.#origin; this._start = ''; }
      this.#setView(this.view === 'years' ? 'months' : 'days');
    }
  }

  #pickMonth(month: number) {
    const d = dateOf(this._focus);
    const y = d.getUTCFullYear();
    const last = utcDay(y, month + 1, 0).getUTCDate();
    this._focus = this.#clamp(toISODate(utcDay(y, month, Math.min(d.getUTCDate(), last))));
    this._start = '';
    this.#setView('days');
  }
  #pickYear(year: number) {
    const d = dateOf(this._focus);
    const last = utcDay(year, d.getUTCMonth() + 1, 0).getUTCDate();
    this._focus = this.#clamp(toISODate(utcDay(year, d.getUTCMonth(), Math.min(d.getUTCDate(), last))));
    this.#setView('months');
  }

  /**
   * An arrow of the head. At the end of what can be chosen it says so and ignores the press. It never takes `disabled`:
   * a browser drops the focus of a button that does, and the pop-up around the calendar closes with it.
   */
  #arrow(label: string, end: boolean, next: boolean, move: () => void) {
    return html`<button type="button" class="pm-calendar-btn" aria-label=${label} aria-disabled=${end ? 'true' : nothing} @click=${() => { if (!end) move(); }}>${lineIcon(next ? AFTER : BEFORE)}</button>`;
  }

  #monthGrid(first: Date, loc: string, labelId: string) {
    const m = first.getUTCMonth();
    const start = addDays(first, -((first.getUTCDay() - this.#weekStart + 7) % 7));
    const wdLong = new Intl.DateTimeFormat(loc, { calendar: 'gregory', weekday: 'long', timeZone: 'UTC' });
    const wdShort = new Intl.DateTimeFormat(loc, { calendar: 'gregory', weekday: 'narrow', timeZone: 'UTC' });
    const full = new Intl.DateTimeFormat(loc, { calendar: 'gregory', dateStyle: 'full', timeZone: 'UTC' });
    const today = todayISO();
    const [rs, reRaw] = this.#range;
    const [from, to] = [this._anchor, this._hover];
    const [rsEff, re] = this.range && from && to ? (to > from ? [from, to] : [to, from]) : [rs, reRaw];
    const week = (w: number) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i));
    const multi = this.#count > 1;
    return html`<table class="pm-calendar-grid" role="grid" aria-labelledby=${labelId} @keydown=${this.#onKey} @pointerleave=${() => (this._hover = undefined)}>
        <thead><tr role="row">${week(0).map((d) => html`<th role="columnheader" scope="col" abbr=${wdLong.format(d)}>${wdShort.format(d)}</th>`)}</tr></thead>
        <tbody>${[0, 1, 2, 3, 4, 5].map((w) => html`<tr role="row">${week(w).map((d) => {
          const iso = toISODate(d);
          const outside = d.getUTCMonth() !== m;
          if (outside && (multi || d.getUTCFullYear() < 1 || d.getUTCFullYear() > 9999)) return html`<td role="presentation"><span role="gridcell" class="pm-day" data-blank aria-hidden="true"></span></td>`;
          const selected = this.range ? iso === rsEff || iso === re : iso === this.value;
          const inRange = this.range && !!rsEff && !!re && iso > rsEff && iso < re;
          const dis = this.#disabled(iso);
          return html`<td role="presentation"><span role="gridcell" class="pm-day" tabindex=${iso === this._focus && !outside ? 0 : -1}
            aria-label=${full.format(d)} aria-selected=${selected ? 'true' : 'false'} aria-disabled=${dis ? 'true' : nothing}
            aria-current=${iso === today ? 'date' : nothing} ?data-today=${iso === today} ?data-outside=${outside}
            ?data-in-range=${inRange} ?data-range-start=${this.range && iso === rsEff} ?data-range-end=${this.range && iso === re}
            @pointerenter=${() => { if (this._anchor) this._hover = iso; }} @click=${(e: MouseEvent) => this.#press(iso, e.detail)}>${d.getUTCDate()}</span></td>`;
        })}</tr>`)}</tbody>
      </table>`;
  }

  override render() {
    const loc = this.#locale;
    const focus = dateOf(this._focus);
    const fy = focus.getUTCFullYear();
    const startD = dateOf(this._start);
    const count = this.#count;
    const firsts = Array.from({ length: count }, (_, i) => addMonths(startD, i));
    const lastFirst = addMonths(startD, count - 1);
    const monthYear = new Intl.DateTimeFormat(loc, { calendar: 'gregory', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const monthName = new Intl.DateTimeFormat(loc, { calendar: 'gregory', month: 'long', timeZone: 'UTC' });
    const monthShort = new Intl.DateTimeFormat(loc, { calendar: 'gregory', month: 'short', timeZone: 'UTC' });
    const yearFmt = new Intl.DateTimeFormat(loc, { calendar: 'gregory', year: 'numeric', timeZone: 'UTC' });
    const [min, max] = [this.#min, this.#max];
    const minY = +min.slice(0, 4);
    const maxY = +max.slice(0, 4);
    const id = `cal-${this._start}`;

    if (this.view === 'months' || this.view === 'years') {
      const years = this.view === 'years';
      const base = years ? Math.floor(fy / 10) * 10 - 1 : fy;
      const cells = Array.from({ length: 12 }, (_, i) => years ? base + i : i);
      const title = years ? `${yearFmt.format(utcDay(base, 0, 1))} – ${yearFmt.format(utcDay(base + 11, 0, 1))}` : yearFmt.format(focus);
      const prevDis = years ? base - 1 < minY : fy - 1 < minY;
      const nextDis = years ? base + 12 > maxY : fy + 1 > maxY;
      const step = (months: number) => { this._focus = this.#clamp(toISODate(addMonths(focus, years ? months * 10 : months))); };
      const curY = new Date().getFullYear();
      const curM = new Date().getMonth();
      return html`<div class="pm-calendar" part="base" data-view=${this.view}>
        <div class="pm-calendar-head">
          ${years ? html`<span class="pm-calendar-btn pm-calendar-title" id=${id} aria-live="polite">${title}</span>` : html`<button type="button" class="pm-calendar-btn pm-calendar-title" id=${id} aria-live="polite"
            aria-label=${msg(this, '{title}, choose year', { title })} @click=${() => this.#setView('years')}>${title}${arrowIcon()}</button>`}
          <span class="nav">
            ${this.#arrow(msg(this, years ? 'Previous years' : 'Previous year'), prevDis, false, () => step(-12))}
            ${this.#arrow(msg(this, years ? 'Next years' : 'Next year'), nextDis, true, () => step(12))}
          </span>
        </div>
        <div class="pm-calendar-picker" role="grid" aria-labelledby=${id} @keydown=${this.#onPickerKey}>
          ${[0, 1, 2, 3].map((r) => html`<div role="row">${cells.slice(r * 3, r * 3 + 3).map((c) => {
            const isFocus = years ? c === fy : c === focus.getUTCMonth();
            const disabled = years ? c < minY || c > maxY
              : toISODate(utcDay(fy, c + 1, 0)) < min || toISODate(utcDay(fy, c, 1)) > max;
            const sel = this.value.split('/').filter(Boolean).some((v) => years ? +v.slice(0, 4) === c : +v.slice(0, 4) === fy && +v.slice(5, 7) - 1 === c);
            const current = years ? c === curY : fy === curY && c === curM;
            const label = years ? yearFmt.format(utcDay(c, 0, 1)) : monthShort.format(utcDay(fy, c, 1));
            return html`<span role="gridcell" class="pm-calendar-cell" tabindex=${isFocus ? 0 : -1} aria-selected=${sel ? 'true' : 'false'}
              aria-disabled=${disabled ? 'true' : nothing} aria-current=${current ? 'date' : nothing} ?data-today=${current}
              aria-label=${years ? label : monthYear.format(utcDay(fy, c, 1))}
              @click=${() => { if (disabled) return; if (years) this.#pickYear(c); else this.#pickMonth(c); }}
              @keydown=${(e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && !disabled) { e.preventDefault(); if (years) this.#pickYear(c); else this.#pickMonth(c); } }}>${label}</span>`;
          })}</div>`)}
        </div>
      </div>`;
    }

    const title = count === 1 ? monthYear.format(startD) : `${monthYear.format(startD)} – ${monthYear.format(lastFirst)}`;
    const month = (iso: string) => iso.slice(0, 7);
    return html`<div class="pm-calendar" part="base" data-view="days">
      <div class="pm-calendar-head">
        <button type="button" class="pm-calendar-btn pm-calendar-title" id=${id} aria-live="polite" aria-label=${msg(this, '{title}, choose month and year', { title })}
          @click=${() => this.#setView('months')}>${title}${arrowIcon()}</button>
        <span class="nav">
          ${this.#arrow(this.prevLabel ?? msg(this, 'Previous month'), month(toISODate(startD)) <= month(min), false, () => this.#shift(-1))}
          ${this.#arrow(this.nextLabel ?? msg(this, 'Next month'), month(toISODate(lastFirst)) >= month(max), true, () => this.#shift(1))}
        </span>
      </div>
      <div class="months">${firsts.map((first, i) => html`<div class="month">
        ${count > 1 ? html`<div class="month-name" id=${`${id}-${i}`}>${monthName.format(first)}</div>` : nothing}
        ${this.#monthGrid(first, loc, count > 1 ? `${id}-${i}` : id)}</div>`)}</div>
    </div>`;
  }
}

defineElement('pm-calendar', PmCalendar);

declare global {
  interface HTMLElementTagNameMap {
    'pm-calendar': PmCalendar;
  }
}
