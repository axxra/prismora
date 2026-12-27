import { closestTarget } from '../event-target';
import type { On } from '../listener';
import { dayOf, localDate } from '../local-date';
import { defaultMessage, msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import schedulerCss from '../styles/scheduler';
import { elementLocale } from '../locale';
import { beforePaint } from '../look';
import { lineIcon } from '../named-icon';
import { AFTER, BEFORE, PLUS } from '../shapes';
import { usable } from '../warn';
import { cssValue } from '../css-value';

export interface SchedulerEvent {
  id?: string | undefined;
  title: string;
  /** Start and end as ISO date-times ("2026-12-14T10:00") or Date objects. */
  start: string | Date;
  end: string | Date;
  /** Colour role: accent (default), secondary, success, warning, danger, info or neutral. */
  tone?: string | undefined;
  /** Shown in the row above the hours instead of on the time grid. */
  allDay?: boolean | undefined;
}
/** What the scheduler shows: a month of days, a week or one day of hours. */
export type SchedulerView = 'month' | 'week' | 'day';
type Placed = { event: SchedulerEvent; top: number; height: number; column: number; columns: number; start: Date; end: Date };

const startOfDay = (d: Date) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (d: Date, n: number) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const sameDay = (a: Date, b: Date) => a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
/** Local date as YYYY-MM-DD. */
export const isoDay = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/**
 * Where a moment is on a day's grid, in minutes of the day's clock: a moment before the day is 0 and one after it is
 * 24 × 60. The grid is the clock on the wall, not time elapsed since midnight: on the day the clocks go forward 10:00
 * is nine hours after midnight, and on the day they go back eleven, and both are on the 10:00 row.
 */
const clockMinutes = (t: Date, day: Date) => (t < startOfDay(day) ? 0 : t >= addDays(day, 1) ? 1440 : t.getHours() * 60 + t.getMinutes() + t.getSeconds() / 60);

/** The minutes an event covers at least: its smallest height, 1.25rem, where an hour is 3rem high (scheduler.css). */
const LINE = 25;

/**
 * Lay out one day's timed events: minutes from the first shown hour, and side-by-side columns for overlaps.
 * Events are clipped to the visible hours; events entirely outside them are left out. Places are clock times (see
 * `clockMinutes`): an event in the hour that comes twice when the clocks go back is drawn in that hour's row either
 * time, and one that runs over the hour that is skipped when they go forward is drawn over that row too.
 */
export function layoutDay(events: SchedulerEvent[], day: Date, startHour: number, endHour: number): Placed[] {
  const from = startHour * 60;
  const to = endHour * 60;
  const dayStart = startOfDay(day).getTime();
  const dayEnd = addDays(day, 1).getTime();
  const items = events
    .filter((e) => !e.allDay)
    .map((event) => ({ event, start: localDate(event.start), end: localDate(event.end) }))
    .filter((e) => !Number.isNaN(e.start.getTime()) && !Number.isNaN(e.end.getTime()) && e.start.getTime() < dayEnd && e.end.getTime() > dayStart)
    .map((e) => ({ ...e, from: clockMinutes(e.start, day), to: clockMinutes(e.end, day) }))
    .filter((e) => e.from < to && e.to > from)
    .sort((a, b) => a.from - b.from || a.start.getTime() - b.start.getTime() || b.to - a.to);
  const placed: Placed[] = [];
  let cluster: Placed[] = [];
  let clusterEnd = 0;
  /** Where the last event of each column of the cluster ends. */
  let ends: number[] = [];
  const close = () => { for (const p of cluster) p.columns = ends.length; cluster = []; ends = []; };
  // A short event is drawn as high as its line of text, so the next one stands beside it, not over it.
  const drawnEnd = (p: Placed) => p.top + Math.max(p.height, LINE);
  for (const it of items) {
    const s = Math.max(it.from, from);
    const e = Math.max(s + 15, Math.min(it.to, to));
    if (cluster.length && s - from >= clusterEnd) close();
    // First column whose last event has ended.
    const free = ends.findIndex((end) => end <= s - from);
    const column = free < 0 ? ends.length : free;
    const p: Placed = { event: it.event, start: it.start, end: it.end, top: s - from, height: e - s, column, columns: 1 };
    cluster.push(p); placed.push(p);
    ends[column] = drawnEnd(p);
    clusterEnd = Math.max(clusterEnd, drawnEnd(p));
  }
  close();
  return placed;
}

export interface PmSchedulerEvents {
  'pm-event-click': { event: SchedulerEvent };
  'pm-slot-click': { start: string; end: string };
  'pm-navigate': { date: string | undefined; view: SchedulerView; from: string; to: string };
}

/**
 * Scheduler: a month, week or day calendar with events on an hourly grid (bookings, shifts, meetings).
 *
 * Overlapping events sit side by side, all-day events get their own row and a line marks the current time. It
 * switches to one day when narrow (a month stays a month, with a count per day). In the month view each day's
 * number opens that day, and a day with more events than fit has a "more" button that does the same. Every event is a button named with its title and times; each day has an "Add"
 * button so new events do not depend on clicking the grid. The element shows events; your code stores them.
 *
 * On paper it is as high as its hours and as wide as the sheet, and leaves its buttons out. A setting that it cannot
 * use (`week-start="8"`) is its default, and the console says so.
 *
 * Days the clocks change: the grid is the clock on the wall, in the time zone of the browser. An event at 10:00 is on
 * the 10:00 row and a click there says 10:00, on those days too. The hour skipped when the clocks go forward has its
 * row, and a click on it starts at the time the clock goes on to (03:00 for 02:00); an event in the hour that comes
 * twice when they go back is drawn in that hour's row either time, and a click there gives that clock time, which
 * `new Date()` reads as the first of the two. Store an event as an instant (with its offset, or `Z`) when that matters.
 * @tag pm-scheduler
 * @fires pm-event-click - An event was activated.
 * @fires pm-slot-click - An empty time was clicked, or a day's Add button was used. `detail.start` and `detail.end` are local ISO date-times: the clock time of the row (see "Days the clocks change").
 * @fires pm-navigate - The shown period or view changed.
 * @csspart base - The whole calendar.
 * @csspart bar - The row with Today, previous/next and the view switch.
 * @csspart day - One day's time column.
 * @csspart event - An event button.
 * @example <pm-scheduler label="Team calendar" date="2026-12-14" events='[{"title":"Stand-up","start":"2026-12-14T09:30","end":"2026-12-14T10:00"}]'></pm-scheduler>
 */
export class PmScheduler extends PmElement<PmSchedulerEvents> {
  static override componentName = 'scheduler';
  static override styles = [...PmElement.styles, toneCss, buttonCss, schedulerCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    events: { type: Array }, date: {}, view: { reflect: true }, startHour: { type: Number, attribute: 'start-hour' }, endHour: { type: Number, attribute: 'end-hour' },
    weekStart: { type: Number, attribute: 'week-start' }, label: {}, locale: {}, height: {}, hideWeekends: { type: Boolean, attribute: 'hide-weekends' },
    _narrow: { state: true }, _now: { state: true },
  };
  /** The events to show: { id, title, start, end, tone, allDay }. An array, or JSON in the attribute. */
  declare events: SchedulerEvent[];
  /** A day in the period to show, as YYYY-MM-DD (default today). A date and time is the day it has where the reader is. */
  declare date?: string | undefined;
  /** month, week (default) or day. Narrow containers show one day instead of a week. */
  declare view: SchedulerView;
  /** First hour on the grid, 0 to 23 (default 7). */
  declare startHour: number;
  /** Hour the grid ends at, 1 to 24 (default 20). */
  declare endHour: number;
  /** First day of the week: 0 Sunday, 1 Monday (default) to 6 Saturday. */
  declare weekStart: number;
  /** Accessible name of the calendar. */
  declare label: string;
  /** Language for day and month names (default: the page language). */
  declare locale?: string | undefined;
  /** Maximum height of the grid before it scrolls: any CSS length (default 32rem). */
  declare height?: string | undefined;
  /** Leave out Saturday and Sunday in the week view. */
  declare hideWeekends: boolean;
  declare _narrow: boolean;
  declare _now: number;
  #resize?: ResizeObserver | undefined;
  #frame = 0;
  #timer = 0;

  constructor() {
    super();
    this.events = []; this.view = 'week'; this.startHour = 7; this.endHour = 20; this.weekStart = 1; this.label = 'Calendar';
    this.hideWeekends = false; this._narrow = false; this._now = Date.now();
  }
  override connectedCallback() {
    super.connectedCallback();
    // A change of width is drawn in the next frame, never in the one its size was reported in: a narrow month has
    // shorter days, and a height changed there, seen by an observer of anything around it (a router's of <html>), is
    // a "ResizeObserver loop" error, which error monitors record.
    this.#resize = new ResizeObserver(([entry]) => {
      const width = entry?.contentRect.width ?? 999;
      cancelAnimationFrame(this.#frame);
      this.#frame = requestAnimationFrame(() => this.#fit(width));
    });
    this.#resize.observe(this);
    this.#timer = window.setInterval(() => { this._now = Date.now(); }, 60_000);
  }
  override disconnectedCallback() { super.disconnectedCallback(); this.#resize?.disconnect(); cancelAnimationFrame(this.#frame); clearInterval(this.#timer); }
  /** Narrow or not before the first paint, so no frame is drawn the other way. */
  protected override firstUpdated(changed: PropertyValues<this>): void {
    super.firstUpdated(changed);
    beforePaint(this, () => { const width = this.clientWidth; return () => this.#fit(width); });
  }
  #fit(width: number) { this._narrow = width < 544; }

  get #locale() { return elementLocale(this, this.locale); }
  get #focus(): Date { return localDate(dayOf(this, 'date', this.date) ?? isoDay(new Date(this._now))); }
  get #mode(): SchedulerView {
    const view = usable(this, 'view', this.view, ['month', 'week', 'day'].includes(this.view));
    return view === 'month' ? 'month' : this._narrow || view === 'day' ? 'day' : 'week';
  }
  /** The days on screen (in the month view, whole weeks from the one with the 1st to the one with the last day). */
  get days(): Date[] {
    const focus = this.#focus;
    const mode = this.#mode;
    if (mode === 'day') return [focus];
    const from = mode === 'month' ? new Date(focus.getFullYear(), focus.getMonth(), 1) : focus;
    const weekStart = usable(this, 'week-start', this.weekStart, [0, 1, 2, 3, 4, 5, 6].includes(this.weekStart)) ?? 1;
    const first = addDays(from, -((from.getDay() - weekStart + 7) % 7));
    const last = mode === 'month' ? new Date(focus.getFullYear(), focus.getMonth() + 1, 0) : first;
    const weeks = Math.floor(Math.round((last.getTime() - first.getTime()) / 86_400_000) / 7) + 1;
    return Array.from({ length: 7 * weeks }, (_x, i) => addDays(first, i)).filter((d) => !this.hideWeekends || (d.getDay() !== 0 && d.getDay() !== 6));
  }
  #go(to: Date, view = this.view) {
    this.date = isoDay(to);
    this.view = view;
    this.updateComplete.then(() => {
      const days = this.days;
      const first = days[0], last = days.at(-1);
      if (first && last) this.emit('pm-navigate', { date: this.date, view: this.#mode, from: isoDay(first), to: isoDay(last) });
    });
  }
  /** Show the previous or next period (-1 or 1). */
  step(dir: 1 | -1) {
    const f = this.#focus;
    const mode = this.#mode;
    // A month step keeps the day where it can (31 January goes to 28 February, not to 3 March).
    this.#go(mode === 'month' ? new Date(f.getFullYear(), f.getMonth() + dir, Math.min(f.getDate(), new Date(f.getFullYear(), f.getMonth() + dir + 1, 0).getDate())) : addDays(f, dir * (mode === 'day' ? 1 : 7)));
  }
  /** Every event on a day, all-day ones first, then by start time. */
  #onDay(d: Date): SchedulerEvent[] {
    const from = startOfDay(d).getTime();
    const to = addDays(d, 1).getTime();
    const timed = this.events.filter((e) => !e.allDay && localDate(e.start).getTime() < to && localDate(e.end).getTime() > from)
      .sort((a, b) => localDate(a.start).getTime() - localDate(b.start).getTime());
    return [...this.#allDay(d), ...timed];
  }
  /** Show today. */
  today() { this.#go(startOfDay(new Date())); }

  /** An all-day event covers every day from its start to its end (an end at midnight belongs to the day before). */
  #allDay(d: Date): SchedulerEvent[] {
    return this.events.filter((e) => e.allDay && startOfDay(localDate(e.start)).getTime() <= d.getTime() && d.getTime() <= startOfDay(new Date(Math.max(localDate(e.start).getTime(), localDate(e.end).getTime() - 1))).getTime());
  }
  #start = 0;
  #end = 24;
  #any(days: Date[]) { return days.some((d) => (this.#mode === 'month' ? this.#onDay(d).length : this.#allDay(d).length || layoutDay(this.events, d, this.#start, this.#end).length)); }
  #time(d: Date) { return new Intl.DateTimeFormat(this.#locale, { calendar: 'gregory', hour: 'numeric', minute: '2-digit' }).format(d); }
  /**
   * A time on the grid, `minutes` after the first hour shown, as a local date-time: the clock time of the row (wall
   * clock, the hour the label says), not the time elapsed since midnight. In the hour skipped when the clocks go
   * forward it is the time the clock goes on to (02:30 becomes 03:30); in the hour that comes twice it is that clock
   * time, which `new Date()` reads as the first of the two.
   */
  #slot(day: Date, minutes: number) {
    const start = new Date(day.getFullYear(), day.getMonth(), day.getDate(), this.#start, minutes);
    const end = new Date(start.getFullYear(), start.getMonth(), start.getDate(), start.getHours() + 1, start.getMinutes());
    const iso = (d: Date) => `${isoDay(d)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
    this.emit('pm-slot-click', { start: iso(start), end: iso(end) });
  }
  #onGridClick(day: Date, e: On<HTMLElement, MouseEvent>) {
    if (closestTarget(e, '.pm-scheduler-event')) return;
    const col = e.currentTarget;
    const hourPx = col.offsetHeight / Math.max(1, this.#end - this.#start);
    const minutes = Math.floor(((e.clientY - col.getBoundingClientRect().top) / hourPx) * 2) * 30;
    this.#slot(day, Math.max(0, minutes));
  }

  /** The month grid: a cell per day with its events, or only their number when narrow. */
  #month(days: Date[], today: Date, fmtFull: Intl.DateTimeFormat) {
    const focus = this.#focus;
    const fmtDay = new Intl.DateTimeFormat(this.#locale, { calendar: 'gregory', weekday: 'short' });
    const fit = this._narrow ? 0 : 3;
    const open = (d: Date) => this.#go(d, 'day');
    return html`<div class="pm-scheduler-scroll" tabindex="0" role="group" aria-label="${defaultMessage(this, 'label', this.label, 'Calendar')}: ${new Intl.DateTimeFormat(this.#locale, { calendar: 'gregory', month: 'long', year: 'numeric' }).format(focus)}">
      <div class="pm-scheduler-month" ?data-narrow=${this._narrow}>
        ${days.slice(0, this.hideWeekends ? 5 : 7).map((d) => html`<span class="pm-scheduler-weekday" aria-hidden="true">${fmtDay.format(d)}</span>`)}
        ${days.map((d) => {
          const list = this.#onDay(d);
          const shown = !fit ? [] : list.length <= fit ? list : list.slice(0, fit - 1);
          const more = list.length - shown.length;
          const name = fmtFull.format(d);
          return html`<div class="pm-scheduler-cell" part="day" ?data-today=${sameDay(d, today)} ?data-outside=${d.getMonth() !== focus.getMonth()}
            @click=${(e: MouseEvent) => { if (!closestTarget(e, 'button')) this.#slot(d, 120); }}>
            <h3><button type="button" class="pm-scheduler-date" aria-label=${name} aria-current=${sameDay(d, today) ? 'date' : nothing} @click=${() => open(d)}>${d.getDate()}</button></h3>
            ${shown.length ? html`<ul aria-label=${translate(this, 'Events on {date}', { date: name })}>${shown.map((ev) => html`<li><button type="button" class="pm-scheduler-event" part="event" data-short data-tone=${ev.tone ?? 'accent'}
              @click=${() => this.emit('pm-event-click', { event: ev })}><b>${ev.title}</b><span class="pm-visually-hidden">, ${ev.allDay ? translate(this, 'all day') : translate(this, '{from} to {to}', { from: this.#time(localDate(ev.start)), to: this.#time(localDate(ev.end)) })}</span></button></li>`)}</ul>` : nothing}
            ${more ? html`<button type="button" class="pm-scheduler-more" aria-label=${translate(this, fit ? '{n} more on {date}' : more === 1 ? '1 event on {date}' : '{n} events on {date}', { n: more, date: name })} @click=${() => open(d)}>${fit ? `+${more}` : more}</button>` : nothing}
          </div>`;
        })}
      </div>
    </div>`;
  }

  override render() {
    const days = this.days;
    const loc = this.#locale;
    this.#start = Math.trunc(usable(this, 'start-hour', this.startHour, this.startHour >= 0 && this.startHour < 24) ?? 7);
    this.#end = Math.max(this.#start + 1, Math.ceil(usable(this, 'end-hour', this.endHour, this.endHour > 0 && this.endHour <= 24) ?? 20));
    // Keep configured hours on quiet days, extending the grid only for events in this period.
    const first = days[0], last = days.at(-1);
    if (this.#mode !== 'month' && first && last) {
      for (const event of this.events) {
        if (event.allDay) continue;
        const start = localDate(event.start); const end = localDate(event.end);
        if (!(start < addDays(last, 1) && end > first && start < end)) continue;
        const midnight = localDate(end.getTime() - 1);
        if (startOfDay(start).getTime() !== startOfDay(midnight).getTime()) { this.#start = 0; this.#end = 24; break; }
        this.#start = Math.min(this.#start, start.getHours());
        this.#end = Math.max(this.#end, midnight.getHours() + 1);
      }
    }
    const hours = this.#end - this.#start;
    const today = new Date(this._now);
    const mode = this.#mode;
    const fmtDay = new Intl.DateTimeFormat(loc, { calendar: 'gregory', weekday: 'short' });
    const fmtFull = new Intl.DateTimeFormat(loc, { calendar: 'gregory', weekday: 'long', day: 'numeric', month: 'long' });
    const title = mode === 'month' ? new Intl.DateTimeFormat(loc, { calendar: 'gregory', month: 'long', year: 'numeric' }).format(this.#focus)
      : mode === 'day'
      ? new Intl.DateTimeFormat(loc, { calendar: 'gregory', weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' }).format(days[0])
      : new Intl.DateTimeFormat(loc, { calendar: 'gregory', day: 'numeric', month: 'short', year: 'numeric' }).formatRange(first ?? this.#focus, last ?? this.#focus);
    const hourLabel = new Intl.DateTimeFormat(loc, { calendar: 'gregory', hour: 'numeric' });
    const nowMin = (today.getHours() - this.#start) * 60 + today.getMinutes();
    const none = this.#any(days) ? '' : translate(this, 'Nothing here');
    // Short or all-day events show only their title; the time stays in the accessible name.
    const evButton = (ev: SchedulerEvent, range: string, style?: string, short = !style) => html`<button type="button" class="pm-scheduler-event" part="event" data-tone=${ev.tone ?? 'accent'} style=${style ?? nothing}
      ?data-short=${short} @click=${() => this.emit('pm-event-click', { event: ev })}><b>${ev.title}</b><span class=${short ? 'pm-visually-hidden' : ''}><span class="pm-visually-hidden">, </span>${range}</span></button>`;
    return html`<section class="pm-scheduler" part="base" aria-label=${defaultMessage(this, 'label', this.label, 'Calendar')} style="--_days: ${mode === 'month' ? (this.hideWeekends ? 5 : 7) : days.length}; ${this.height ? `--_height: ${cssValue(this.height)}` : ''}">
      <div class="pm-scheduler-bar" part="bar">
        <button type="button" class="pm-button" data-variant="outline" data-tone="neutral" data-size="sm" @click=${() => this.today()}>${translate(this, 'Today')}</button>
        <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label=${mode === 'month' ? translate(this, 'Previous month') : mode === 'day' ? translate(this, 'Previous day') : translate(this, 'Previous week')} @click=${() => this.step(-1)}>${lineIcon(BEFORE)}</button>
        <button type="button" class="pm-button" data-variant="ghost" data-tone="neutral" data-size="sm" data-icon aria-label=${mode === 'month' ? translate(this, 'Next month') : mode === 'day' ? translate(this, 'Next day') : translate(this, 'Next week')} @click=${() => this.step(1)}>${lineIcon(AFTER)}</button>
        <h2 class="pm-scheduler-title" aria-live="polite">${title}</h2>
        <div class="pm-scheduler-views" role="group" aria-label=${translate(this, 'View')}>
          <button type="button" aria-pressed=${String(mode === 'day')} @click=${() => this.#go(this.#focus, 'day')}>${translate(this, 'Day')}</button>
          ${this._narrow ? nothing : html`<button type="button" aria-pressed=${String(mode === 'week')} @click=${() => this.#go(this.#focus, 'week')}>${translate(this, 'Week')}</button>`}
          <button type="button" aria-pressed=${String(mode === 'month')} @click=${() => this.#go(this.#focus, 'month')}>${translate(this, 'Month')}</button>
        </div>
      </div>
      ${mode === 'month' ? this.#month(days, today, fmtFull) : html`      <div class="pm-scheduler-scroll" tabindex="0" role="group" aria-label="${defaultMessage(this, 'label', this.label, 'Calendar')}: ${title}">
        <div class="pm-scheduler-grid">
          <div class="pm-scheduler-corner"></div>
          ${days.map((d) => {
            const allDay = this.#allDay(d);
            return html`<div class="pm-scheduler-day-head" ?data-today=${sameDay(d, today)}>
              <h3 aria-label=${fmtFull.format(d)}>${fmtDay.format(d)} <b>${d.getDate()}</b></h3>
              <button type="button" class="pm-scheduler-add" aria-label=${translate(this, 'Add event on {date}', { date: fmtFull.format(d) })} title=${translate(this, 'Add event')} @click=${() => this.#slot(d, 120)}>${lineIcon(PLUS)}</button>
              ${allDay.length ? html`<div class="pm-scheduler-allday">${allDay.map((ev) => evButton(ev, translate(this, 'all day')))}</div>` : nothing}
            </div>`;
          })}
          <div class="pm-scheduler-times" aria-hidden="true">${Array.from({ length: hours }, (_x, i) => html`<span>${hourLabel.format(new Date(2000, 0, 1, this.#start + i))}</span>`)}</div>
          ${days.map((d) => {
            const placed = layoutDay(this.events, d, this.#start, this.#end);
            return html`<div class="pm-scheduler-day" part="day" ?data-today=${sameDay(d, today)} style="block-size: calc(var(--_hour) * ${hours})" @click=${(e: On<HTMLElement, MouseEvent>) => this.#onGridClick(d, e)}>
              ${sameDay(d, today) && nowMin >= 0 && nowMin <= hours * 60 ? html`<div class="pm-scheduler-now" style="inset-block-start: calc(var(--_hour) * ${nowMin / 60})"></div>` : nothing}
              <ul aria-label=${translate(this, 'Events on {date}', { date: fmtFull.format(d) })}>${placed.map((p) => html`<li>${evButton(p.event, translate(this, '{from} to {to}', { from: this.#time(p.start), to: this.#time(p.end) }),
                `inset-block-start: calc(var(--_hour) * ${p.top / 60}); block-size: calc(var(--_hour) * ${p.height / 60}); inset-inline-start: ${(p.column / p.columns) * 100}%; inline-size: ${100 / p.columns}%`, p.height < 45)}</li>`)}</ul>
            </div>`;
          })}
        </div>
      </div>`}
      <div class=${none ? 'pm-scheduler-empty' : nothing} role="status">${none}</div>
    </section>`;
  }
}

defineElement('pm-scheduler', PmScheduler);

declare global {
  interface HTMLElementTagNameMap {
    'pm-scheduler': PmScheduler;
  }
}
