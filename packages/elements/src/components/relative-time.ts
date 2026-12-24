import { dateFormat, isDay, localDate } from '../local-date';
import { html, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { elementLocale } from '../locale';
import { formatRelative as relative } from '../utils/format';

/**
 * "3 minutes ago" / "in 2 days" for a date, in the given locale: `formatRelative` of
 * `@prismora/elements/utils/format` with the locale second. An invalid date gives "".
 */
export function formatRelative(date: Date, locale = 'en', now = Date.now(), numeric: 'auto' | 'always' = 'auto'): string {
  return relative(date, now, locale, numeric);
}

/**
 * Relative time ("5 minutes ago", "in 2 days") that keeps itself up to date. Renders a `<time>` with the full date
 * as a tooltip. `format="datetime"` shows an absolute, locale-formatted date instead.
 * @tag pm-relative-time
 * @example <pm-relative-time datetime="2026-12-01T09:30:00Z"></pm-relative-time>
 */
export class PmRelativeTime extends PmElement {
  static override componentName = 'relative-time';
  static override properties: PropertyDeclarations = {
    datetime: { reflect: true }, locale: {}, format: {}, numeric: {}, dateStyle: { attribute: 'date-style' }, timeStyle: { attribute: 'time-style' }, _now: { state: true },
  };
  /** ISO date and time, or a date alone ("2026-12-04"): that is a day of the reader's calendar ("today", "in 3 days"). */
  declare datetime: string;
  declare locale?: string | undefined;
  /** relative (default) or datetime. */
  declare format: 'relative' | 'datetime';
  /** "auto" says "yesterday"; "always" says "1 day ago". */
  declare numeric: 'auto' | 'always';
  /** How the date is written with `format="datetime"` (Intl dateStyle, default medium). */
  declare dateStyle?: 'full' | 'long' | 'medium' | 'short' | undefined;
  /** How the time is written with `format="datetime"` (Intl timeStyle; no time when left off). */
  declare timeStyle?: 'full' | 'long' | 'medium' | 'short' | undefined;
  declare _now: number;
  #timer?: ReturnType<typeof setTimeout> | undefined;
  constructor() { super(); this.datetime = ''; this.format = 'relative'; this.numeric = 'auto'; this._now = Date.now(); }
  get #locale() { return elementLocale(this, this.locale) ?? 'en'; }
  override disconnectedCallback() { super.disconnectedCallback(); clearTimeout(this.#timer); }
  protected override updated() {
    clearTimeout(this.#timer);
    if (this.format !== 'relative' || !this.isConnected) return;
    const d = localDate(this.datetime).getTime();
    if (Number.isNaN(d)) return;
    const now = Date.now();
    const age = Math.abs(now - d);
    const wait = age < 6e4 ? 1e4 : age < 36e5 ? 3e4 : age < 864e5 ? 6e5 : 36e5;
    // At midnight "today" is "yesterday".
    this.#timer = setTimeout(() => { this._now = Date.now(); }, Math.min(wait, new Date(now).setHours(24, 0, 0, 0) - now));
  }
  override render() {
    const d = localDate(this.datetime);
    if (Number.isNaN(d.getTime())) return html`<slot></slot>`;
    const loc = this.#locale;
    const full = dateFormat(loc, { dateStyle: 'full', timeStyle: isDay(this.datetime) ? undefined : 'short' }).format(d);
    const text = this.format === 'datetime'
      ? dateFormat(loc, { dateStyle: this.dateStyle ?? 'medium', timeStyle: this.timeStyle }).format(d)
      : relative(this.datetime, Date.now(), loc, this.numeric);
    return html`<time part="base" datetime=${this.datetime} title=${full}>${text}</time>`;
  }
}

defineElement('pm-relative-time', PmRelativeTime);

declare global {
  interface HTMLElementTagNameMap {
    'pm-relative-time': PmRelativeTime;
  }
}
