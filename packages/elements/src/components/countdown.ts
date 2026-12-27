import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { localDate } from '../local-date';
import { elementLocale } from '../locale';
import helpersCss from '../styles/helpers';

export interface PmCountdownEvents { 'pm-complete': void }

/** What `units` names: the seconds of each unit, and the word under its number (a short one where a column is narrow). */
const UNITS: Record<string, [seconds: number, unit: string, word: 'long' | 'short']> = {
  d: [86400, 'day', 'long'], h: [3600, 'hour', 'long'], m: [60, 'minute', 'short'], s: [1, 'second', 'short'],
};

/**
 * Countdown to a date and time (a launch, an offer ending, a session expiring).
 *
 * Shows days, hours, minutes and seconds, updates every second and fires `pm-complete` at zero, never before it has a
 * `to`. The words and the digits are those of the language of the page. Screen readers get the remaining time once a
 * minute, not every second.
 * @tag pm-countdown
 * @slot - Shown instead of the numbers once the time has passed.
 * @fires pm-complete - The target time was reached.
 * @example <pm-countdown to="2027-01-01T00:00:00Z" label="Launch in"></pm-countdown>
 */
export class PmCountdown extends PmElement<PmCountdownEvents> {
  static override componentName = 'countdown';
  static override styles = [...PmElement.styles, helpersCss, css`:host { display: inline-block; }`];
  static override properties: PropertyDeclarations = { to: {}, label: {}, size: { reflect: true }, variant: { reflect: true }, units: {}, _now: { state: true } };
  /** Target time: an ISO date-time ("2027-01-01T00:00:00Z"), a date ("2027-01-01": midnight where the reader is), or a number of seconds from now ("90"). */
  declare to?: string | undefined;
  /** Accessible name, e.g. "Offer ends in". */
  declare label?: string | undefined;
  declare size?: 'sm' | 'md' | undefined;
  /** blocks (default: big numbers with labels) or inline (fits in a sentence: "2d 4h 10m 5s"). */
  declare variant?: 'blocks' | 'inline' | undefined;
  /** Which units to show, largest first (default "d,h,m,s"). */
  declare units?: string | undefined;
  declare _now: number;
  #timer = 0;
  #target = NaN;
  #done = false;

  constructor() { super(); this._now = Date.now(); }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('to')) {
      const t = this.to ?? '';
      this._now = Date.now();
      this.#target = /^\d+(\.\d+)?$/.test(t.trim()) ? this._now + Number(t) * 1000 : localDate(t).getTime();
      this.#done = false;
    }
  }
  override connectedCallback() { super.connectedCallback(); this.#timer = window.setInterval(() => { this._now = Date.now(); }, 1000); }
  override disconnectedCallback() { super.disconnectedCallback(); clearInterval(this.#timer); }

  /** Milliseconds left (0 when passed or the date is invalid). */
  get remaining() { return Number.isFinite(this.#target) ? Math.max(0, this.#target - this._now) : 0; }

  protected override updated() {
    if (!this.#done && Number.isFinite(this.#target) && this.remaining === 0) { this.#done = true; this.emit('pm-complete'); }
  }

  override render() {
    const locale = elementLocale(this);
    const amount = (n: number, unit: string, unitDisplay: 'long' | 'short' | 'narrow') => new Intl.NumberFormat(locale, { style: 'unit', unit, unitDisplay }).formatToParts(n);
    const text = (parts: Intl.NumberFormatPart[]) => parts.map((p) => p.value).join('');
    let s = Math.ceil(this.remaining / 1000);
    const units = (this.units ?? 'd,h,m,s').split(',').flatMap((name) => {
      const known = UNITS[name.trim()];
      if (!known) return [];
      const [seconds, unit, word] = known;
      const n = Math.floor(s / seconds);
      s -= n * seconds;
      return { n, word: text(amount(n, unit, word).filter((p) => p.type === 'unit')), short: amount(n, unit, 'narrow') };
    });
    if (this.remaining === 0 && this.#done) return html`<span part="base"><slot>${units.map((u) => text(u.short)).join(' ')}</slot></span>`;
    // Announced text changes once a minute.
    const mins = Math.ceil(this.remaining / 60000);
    const left: [n: number, unit: string][] = mins >= 1440 ? [[Math.floor(mins / 1440), 'day'], [Math.floor((mins % 1440) / 60), 'hour']]
      : mins >= 60 ? [[Math.floor(mins / 60), 'hour'], [mins % 60, 'minute']] : [[mins, 'minute']];
    const said = left.filter(([n], i) => n || !i).map(([n, unit]) => text(amount(n, unit, 'long')));
    const digits = new Intl.NumberFormat(locale, { minimumIntegerDigits: 2, useGrouping: false });
    const span = (kind: string, content: string) => html`<span class="pm-countdown-${kind}">${content}</span>`;
    return html`<span class="pm-countdown" part="base" data-size=${this.size ?? nothing} data-variant=${this.variant ?? nothing} role="timer" aria-label=${[this.label, new Intl.ListFormat(locale, { type: 'unit' }).format(said)].filter(Boolean).join(' ')}>
      ${units.map((u) => html`<span class="pm-countdown-unit" aria-hidden="true">${this.variant === 'inline' ? u.short.map((p) => span(p.type === 'unit' ? 'label' : 'value', p.value)) : [span('value', digits.format(u.n)), span('label', u.word)]}</span>`)}
    </span>`;
  }
}

defineElement('pm-countdown', PmCountdown);

declare global {
  interface HTMLElementTagNameMap {
    'pm-countdown': PmCountdown;
  }
}
