import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import calendarCss from '../styles/calendar';
import { msg } from '../messages';
import { elementLocale } from '../locale';

/* Plain calendar dates ("YYYY-MM-DD") as UTC-midnight Dates: no timezone drift. */
export const parseISODate = (s?: string | null): Date | undefined => {
  const m = s?.trim().match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!m) return undefined;
  const d = new Date(Date.UTC(+m[1]!, +m[2]! - 1, +m[3]!));
  return d.getUTCMonth() === +m[2]! - 1 ? d : undefined;
};
export const toISODate = (d: Date) => d.toISOString().slice(0, 10);
const addDays = (d: Date, n: number) => new Date(d.getTime() + n * 864e5);
const addMonths = (d: Date, n: number) => {
  const r = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + n, 1));
  const last = new Date(Date.UTC(r.getUTCFullYear(), r.getUTCMonth() + 1, 0)).getUTCDate();
  r.setUTCDate(Math.min(d.getUTCDate(), last));
  return r;
};
export const todayISO = () => { const n = new Date(); return toISODate(new Date(Date.UTC(n.getFullYear(), n.getMonth(), n.getDate()))); };

/** First day of week for a locale (0 = Sunday … 6), via Intl.Locale weekInfo when available. */
export function firstDayOf(locale: string): number {
  try {
    const l = new Intl.Locale(locale) as Intl.Locale & { getWeekInfo?: () => { firstDay: number }; weekInfo?: { firstDay: number } };
    const info = l.getWeekInfo?.() ?? l.weekInfo;
    if (info) return info.firstDay % 7;
  } catch { /* fall through */ }
  return /^en-(US|CA)|^(ja|ko|zh-TW|he|pt-BR)/.test(locale) ? 0 : 1;
}

const ARROW = (flip: boolean) => html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style=${flip ? 'scale: -1 1' : ''}><path d="M15 6l-6 6 6 6"/></svg>`;

export interface PmCalendarEvents { 'pm-change': { value: string } }

/**
 * Calendar (WAI-ARIA date grid) with month and year views: click the title to jump to a month, then to a year.
 *
 * Single date or `range` selection, `months="2"` side by side, min/max, disabled dates, locale-aware week start and
 * names. Keys: arrows move by day/week, PgUp/PgDn month (+Shift year), Home/End week edges, Enter/Space select; in
 * month/year views arrows move, Enter picks, Esc goes back.
 * @tag pm-calendar
 * @fires pm-change - Selection changed. `detail.value` is "YYYY-MM-DD", or "start/end" with `range`.
 * @example <pm-calendar value="2026-12-02"></pm-calendar>
 */
export class PmCalendar extends PmElement<PmCalendarEvents> {
  static override componentName = 'calendar';
  static override styles = [...PmElement.styles, calendarCss, css`:host { display: inline-block; max-inline-size: 100%; } .nav { display: flex; gap: var(--pm-space-0-5); }
    .nav button, .pm-calendar-title { display: grid; place-items: center; min-inline-size: var(--pm-control-height-sm); block-size: var(--pm-control-height-sm); padding: 0; border: 0; border-radius: var(--pm-radius-control); background: none; color: inherit; font: inherit; cursor: pointer; }
    .pm-calendar-title { display: inline-flex; gap: var(--pm-space-1); padding-inline: var(--pm-space-2); margin-inline-start: -.5rem; }
    .pm-calendar-title[disabled] { cursor: default; }
    @media (hover: hover) { :is(.nav button, .pm-calendar-title):hover:not(:disabled) { background: var(--pm-sf-hover); box-shadow: var(--pm-sf-hover-shadow); } } .nav button:disabled { opacity: .35; cursor: not-allowed; }
    :is(.nav button, .pm-calendar-title):focus-visible { outline: var(--pm-ring); }
    .months { display: flex; gap: var(--pm-space-5); align-items: start; flex-wrap: wrap; }
    .month { display: grid; gap: var(--pm-space-1); }
    .month-name { text-align: center; font-weight: var(--pm-font-weight-semibold); text-transform: capitalize; block-size: var(--pm-space-8); display: grid; place-items: center; }`];
  static override properties: PropertyDeclarations = { prevLabel: { attribute: 'prev-label' }, nextLabel: { attribute: 'next-label' },
    value: { reflect: true }, min: {}, max: {}, locale: {}, range: { type: Boolean }, firstDay: { type: Number, attribute: 'first-day' },
    months: { type: Number }, view: { reflect: true },
    isDateDisabled: { attribute: false }, _focus: { state: true }, _hover: { state: true }, _anchor: { state: true }, _start: { state: true },
  };
  /** "YYYY-MM-DD", or "YYYY-MM-DD/YYYY-MM-DD" with `range`. */
  declare value: string;
  /** Name of the previous-month button (default "Previous month"), for another language. */
  declare prevLabel?: string | undefined;
  /** Name of the next-month button (default "Next month"). */
  declare nextLabel?: string | undefined;
  declare min?: string | undefined;
  declare max?: string | undefined;
  /** BCP 47 locale for names and week start (defaults to the document language). */
  declare locale?: string | undefined;
  declare range: boolean;
  /** Override the locale's first day of the week (0 = Sunday). */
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
  get #count() { return Math.min(3, Math.max(1, Math.floor(this.months) || 1)); }

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (!this._focus || (changed.has('value') && this.value && !this.renderRoot.querySelector(':focus'))) {
      const first = this.range ? this.#range[0] : this.value;
      this._focus = this.#clamp(parseISODate(first) ? first! : todayISO());
    }
    // Keep the focused date inside the visible months.
    const f = this._focus.slice(0, 7) + '-01';
    const last = this._start ? toISODate(addMonths(parseISODate(this._start)!, this.#count - 1)) : '';
    if (!this._start || f < this._start) this._start = f;
    else if (f > last) this._start = toISODate(addMonths(parseISODate(f)!, -(this.#count - 1)));
  }

  #clamp(iso: string) {
    if (this.min && iso < this.min) return this.min;
    if (this.max && iso > this.max) return this.max;
    return iso;
  }
  #disabled(iso: string) { return (!!this.min && iso < this.min) || (!!this.max && iso > this.max) || !!this.isDateDisabled?.(iso); }

  /** Show the month containing this date. */
  showDate(iso: string) { if (parseISODate(iso)) { this._focus = this.#clamp(iso); this._start = ''; } }

  #focusSel(sel: string) { this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(sel)?.focus()); }

  #moveFocus(d: Date) {
    this._focus = this.#clamp(toISODate(d));
    this.#focusSel('.pm-day[tabindex="0"]');
  }

  #shift(months: number) {
    const s = addMonths(parseISODate(this._start)!, months);
    this._start = toISODate(s);
    const f = addMonths(parseISODate(this._focus)!, months);
    this._focus = this.#clamp(toISODate(f));
  }

  #origin = '';
  #setView(v: 'days' | 'months' | 'years') {
    if (this.view === 'days' && v !== 'days') this.#origin = this._focus;
    this.view = v;
    this.#focusSel(v === 'days' ? '.pm-day[tabindex="0"]' : '.pm-calendar-cell[tabindex="0"]');
  }

  #select(iso: string) {
    if (this.#disabled(iso)) return;
    this._focus = iso;
    if (this.range) {
      if (!this._anchor) { this._anchor = iso; this.value = `${iso}/`; return; }
      const [a, b] = [this._anchor, iso].sort() as [string, string];
      this._anchor = undefined;
      this.value = `${a}/${b}`;
    } else {
      if (this.value === iso) return;
      this.value = iso;
    }
    this.emit('pm-change', { value: this.value });
  }

  #onKey(e: KeyboardEvent) {
    const d = parseISODate(this._focus)!;
    const rtl = getComputedStyle(this).direction === 'rtl';
    const fd = this.firstDay ?? firstDayOf(this.#locale);
    const dow = (d.getUTCDay() - fd + 7) % 7;
    const map: Record<string, () => Date> = {
      ArrowRight: () => addDays(d, rtl ? -1 : 1), ArrowLeft: () => addDays(d, rtl ? 1 : -1),
      ArrowDown: () => addDays(d, 7), ArrowUp: () => addDays(d, -7),
      Home: () => addDays(d, -dow), End: () => addDays(d, 6 - dow),
      PageUp: () => addMonths(d, e.shiftKey ? -12 : -1), PageDown: () => addMonths(d, e.shiftKey ? 12 : 1),
    };
    if (map[e.key]) { e.preventDefault(); this.#moveFocus(map[e.key]!()); }
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.#select(this._focus); }
  }

  /** Keyboard for the 3×4 month/year pickers. */
  #onPickerKey(e: KeyboardEvent) {
    const rtl = getComputedStyle(this).direction === 'rtl';
    const yearView = this.view === 'years';
    const step = ({ ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1, ArrowDown: 3, ArrowUp: -3, PageDown: yearView ? 10 : 12, PageUp: yearView ? -10 : -12 } as Record<string, number>)[e.key];
    const d = parseISODate(this._focus)!;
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
    const d = parseISODate(this._focus)!;
    const y = d.getUTCFullYear();
    const last = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
    this._focus = this.#clamp(toISODate(new Date(Date.UTC(y, month, Math.min(d.getUTCDate(), last)))));
    this._start = '';
    this.#setView('days');
  }
  #pickYear(year: number) {
    const d = parseISODate(this._focus)!;
    const last = new Date(Date.UTC(year, d.getUTCMonth() + 1, 0)).getUTCDate();
    this._focus = this.#clamp(toISODate(new Date(Date.UTC(year, d.getUTCMonth(), Math.min(d.getUTCDate(), last)))));
    this.#setView('months');
  }

  #monthGrid(first: Date, loc: string, labelId: string) {
    const m = first.getUTCMonth();
    const fd = this.firstDay ?? firstDayOf(loc);
    const start = addDays(first, -((first.getUTCDay() - fd + 7) % 7));
    const wdLong = new Intl.DateTimeFormat(loc, { calendar: 'gregory', weekday: 'long', timeZone: 'UTC' });
    const wdShort = new Intl.DateTimeFormat(loc, { calendar: 'gregory', weekday: 'narrow', timeZone: 'UTC' });
    const full = new Intl.DateTimeFormat(loc, { calendar: 'gregory', dateStyle: 'full', timeZone: 'UTC' });
    const today = todayISO();
    const [rs, reRaw] = this.#range;
    const preview = this.range && this._anchor && this._hover;
    const re = preview ? (this._hover! > this._anchor! ? this._hover : this._anchor) : reRaw;
    const rsEff = preview ? (this._hover! < this._anchor! ? this._hover : this._anchor) : rs;
    const weeks = Array.from({ length: 6 }, (_, w) => Array.from({ length: 7 }, (_, i) => addDays(start, w * 7 + i)));
    const multi = this.#count > 1;
    return html`<table class="pm-calendar-grid" role="grid" aria-labelledby=${labelId} @keydown=${this.#onKey} @pointerleave=${() => (this._hover = undefined)}>
        <thead><tr role="row">${weeks[0]!.map((d) => html`<th role="columnheader" scope="col" abbr=${wdLong.format(d)}>${wdShort.format(d)}</th>`)}</tr></thead>
        <tbody>${weeks.map((week) => html`<tr role="row">${week.map((d) => {
          const iso = toISODate(d);
          const outside = d.getUTCMonth() !== m;
          if (outside && multi) return html`<td role="presentation"><span role="gridcell" class="pm-day" data-blank aria-hidden="true"></span></td>`;
          const selected = this.range ? iso === rsEff || iso === re : iso === this.value;
          const inRange = this.range && !!rsEff && !!re && iso > rsEff && iso < re;
          const dis = this.#disabled(iso);
          return html`<td role="presentation"><span role="gridcell" class="pm-day" tabindex=${iso === this._focus && !outside ? 0 : -1}
            aria-label=${full.format(d)} aria-selected=${selected ? 'true' : 'false'} aria-disabled=${dis ? 'true' : nothing}
            aria-current=${iso === today ? 'date' : nothing} ?data-today=${iso === today} ?data-outside=${outside}
            ?data-in-range=${inRange} ?data-range-start=${this.range && iso === rsEff} ?data-range-end=${this.range && iso === re}
            @pointerenter=${() => { if (this._anchor) this._hover = iso; }} @click=${() => this.#select(iso)}>${d.getUTCDate()}</span></td>`;
        })}</tr>`)}</tbody>
      </table>`;
  }

  override render() {
    const loc = this.#locale;
    const focus = parseISODate(this._focus)!;
    const fy = focus.getUTCFullYear();
    const startD = parseISODate(this._start)!;
    const count = this.#count;
    const firsts = Array.from({ length: count }, (_, i) => addMonths(startD, i));
    const lastFirst = firsts[count - 1]!;
    const monthYear = new Intl.DateTimeFormat(loc, { calendar: 'gregory', month: 'long', year: 'numeric', timeZone: 'UTC' });
    const monthName = new Intl.DateTimeFormat(loc, { calendar: 'gregory', month: 'long', timeZone: 'UTC' });
    const monthShort = new Intl.DateTimeFormat(loc, { calendar: 'gregory', month: 'short', timeZone: 'UTC' });
    const yearFmt = new Intl.DateTimeFormat(loc, { calendar: 'gregory', year: 'numeric', timeZone: 'UTC' });
    const minY = this.min ? +this.min.slice(0, 4) : -Infinity;
    const maxY = this.max ? +this.max.slice(0, 4) : Infinity;
    const id = `cal-${this._start}`;
    const chevron = html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style=${this.view === 'days' ? '' : 'rotate: 180deg'}><path d="M6 9l6 6 6-6"/></svg>`;

    if (this.view === 'months' || this.view === 'years') {
      const years = this.view === 'years';
      const base = years ? Math.floor(fy / 10) * 10 - 1 : fy;
      const cells = Array.from({ length: 12 }, (_, i) => years ? base + i : i);
      const title = years ? `${yearFmt.format(new Date(Date.UTC(base, 0, 1)))} – ${yearFmt.format(new Date(Date.UTC(base + 11, 0, 1)))}` : yearFmt.format(focus);
      const prevDis = years ? base - 1 < minY : fy - 1 < minY;
      const nextDis = years ? base + 12 > maxY : fy + 1 > maxY;
      const step = years ? 120 : 12;
      const curY = new Date().getFullYear();
      const curM = new Date().getMonth();
      return html`<div class="pm-calendar" part="base" data-view=${this.view}>
        <div class="pm-calendar-head">
          <button type="button" class="pm-calendar-title" id=${id} aria-live="polite" ?disabled=${years}
            aria-label=${years ? title : msg(this, '{title}, choose year', { title })} @click=${() => this.#setView('years')}>${title}${years ? nothing : chevron}</button>
          <span class="nav">
            <button type="button" aria-label=${msg(this, years ? 'Previous years' : 'Previous year')} ?disabled=${prevDis} @click=${() => { this._focus = this.#clamp(toISODate(addMonths(focus, -step))); }}>${ARROW(false)}</button>
            <button type="button" aria-label=${msg(this, years ? 'Next years' : 'Next year')} ?disabled=${nextDis} @click=${() => { this._focus = this.#clamp(toISODate(addMonths(focus, step))); }}>${ARROW(true)}</button>
          </span>
        </div>
        <div class="pm-calendar-picker" role="grid" aria-labelledby=${id} @keydown=${this.#onPickerKey}>
          ${[0, 1, 2, 3].map((r) => html`<div role="row">${cells.slice(r * 3, r * 3 + 3).map((c) => {
            const isFocus = years ? c === fy : c === focus.getUTCMonth();
            const disabled = years ? c < minY || c > maxY
              : (!!this.min && toISODate(new Date(Date.UTC(fy, c + 1, 0))) < this.min) || (!!this.max && toISODate(new Date(Date.UTC(fy, c, 1))) > this.max);
            const sel = this.value.split('/').filter(Boolean).some((v) => years ? +v.slice(0, 4) === c : +v.slice(0, 4) === fy && +v.slice(5, 7) - 1 === c);
            const current = years ? c === curY : fy === curY && c === curM;
            const label = years ? yearFmt.format(new Date(Date.UTC(c, 0, 1))) : monthShort.format(new Date(Date.UTC(fy, c, 1)));
            return html`<span role="gridcell" class="pm-calendar-cell" tabindex=${isFocus ? 0 : -1} aria-selected=${sel ? 'true' : 'false'}
              aria-disabled=${disabled ? 'true' : nothing} aria-current=${current ? 'date' : nothing} ?data-today=${current}
              aria-label=${years ? label : monthYear.format(new Date(Date.UTC(fy, c, 1)))}
              @click=${() => { if (disabled) return; if (years) this.#pickYear(c); else this.#pickMonth(c); }}
              @keydown=${(e: KeyboardEvent) => { if ((e.key === 'Enter' || e.key === ' ') && !disabled) { e.preventDefault(); if (years) this.#pickYear(c); else this.#pickMonth(c); } }}>${label}</span>`;
          })}</div>`)}
        </div>
      </div>`;
    }

    const title = count === 1 ? monthYear.format(firsts[0]!) : `${monthYear.format(firsts[0]!)} – ${monthYear.format(lastFirst)}`;
    const prevMonthEnd = toISODate(addDays(firsts[0]!, -1));
    const nextMonthStart = toISODate(addMonths(lastFirst, 1));
    return html`<div class="pm-calendar" part="base" data-view="days">
      <div class="pm-calendar-head">
        <button type="button" class="pm-calendar-title" id=${id} aria-live="polite" aria-label=${msg(this, '{title}, choose month and year', { title })}
          @click=${() => this.#setView('months')}>${title}${chevron}</button>
        <span class="nav">
          <button type="button" aria-label=${this.prevLabel ?? msg(this, 'Previous month')} ?disabled=${!!this.min && prevMonthEnd < this.min} @click=${() => this.#shift(-1)}>${ARROW(false)}</button>
          <button type="button" aria-label=${this.nextLabel ?? msg(this, 'Next month')} ?disabled=${!!this.max && nextMonthStart > this.max} @click=${() => this.#shift(1)}>${ARROW(true)}</button>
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
