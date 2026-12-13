import { html, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import { elementLocale } from '../locale';

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [['year', 31536e6], ['month', 2592e6], ['week', 6048e5], ['day', 864e5], ['hour', 36e5], ['minute', 6e4], ['second', 1e3]];

/** "3 minutes ago" / "in 2 days" for a date, in the given locale. */
export function formatRelative(date: Date, locale = 'en', now = Date.now(), numeric: 'auto' | 'always' = 'auto'): string {
  const diff = date.getTime() - now;
  const rtf = new Intl.RelativeTimeFormat(locale, { numeric });
  for (const [unit, ms] of UNITS) if (Math.abs(diff) >= ms || unit === 'second') return rtf.format(Math.round(diff / ms), unit);
  return '';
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
  /** ISO date/time. */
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
    const d = new Date(this.datetime).getTime();
    if (Number.isNaN(d)) return;
    const age = Math.abs(Date.now() - d);
    const wait = age < 6e4 ? 1e4 : age < 36e5 ? 3e4 : age < 864e5 ? 6e5 : 36e5;
    this.#timer = setTimeout(() => { this._now = Date.now(); }, wait);
  }
  override render() {
    const d = new Date(this.datetime);
    if (Number.isNaN(d.getTime())) return html`<slot></slot>`;
    const loc = this.#locale;
    const full = new Intl.DateTimeFormat(loc, { dateStyle: 'full', timeStyle: 'short' }).format(d);
    const text = this.format === 'datetime'
      ? new Intl.DateTimeFormat(loc, { dateStyle: this.dateStyle ?? 'medium', timeStyle: this.timeStyle }).format(d)
      : formatRelative(d, loc, this._now, this.numeric);
    return html`<time part="base" datetime=${this.datetime} title=${full}>${text}</time>`;
  }
}

defineElement('pm-relative-time', PmRelativeTime);

declare global {
  interface HTMLElementTagNameMap {
    'pm-relative-time': PmRelativeTime;
  }
}
