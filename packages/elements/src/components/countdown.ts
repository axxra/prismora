import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import helpersCss from '../styles/helpers';

export interface PmCountdownEvents { 'pm-complete': void }

/**
 * Countdown to a date and time (a launch, an offer ending, a session expiring).
 *
 * Shows days, hours, minutes and seconds, updates every second and fires `pm-complete` at zero. Screen readers get
 * the remaining time once a minute, not every second.
 * @tag pm-countdown
 * @slot - Shown instead of the numbers once the time has passed.
 * @fires pm-complete - The target time was reached.
 * @example <pm-countdown to="2027-01-01T00:00:00Z" label="Launch in"></pm-countdown>
 */
export class PmCountdown extends PmElement<PmCountdownEvents> {
  static override componentName = 'countdown';
  static override styles = [...PmElement.styles, helpersCss, css`:host { display: inline-block; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = { to: {}, label: {}, size: { reflect: true }, variant: { reflect: true }, units: {}, _now: { state: true } };
  /** Target time: an ISO date-time ("2027-01-01T00:00:00Z"), or a number of seconds from now ("90"). */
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
  #target = 0;
  #done = false;

  constructor() { super(); this._now = Date.now(); }
  protected override willUpdate(changed: Map<PropertyKey, unknown>) {
    super.willUpdate(changed as never);
    if (changed.has('to')) {
      const t = this.to ?? '';
      this.#target = /^\d+(\.\d+)?$/.test(t.trim()) ? Date.now() + Number(t) * 1000 : Date.parse(t);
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
    let s = Math.ceil(this.remaining / 1000);
    const want = (this.units ?? 'd,h,m,s').split(',').map((u) => u.trim());
    const SIZE: Record<string, [number, string, string]> = { d: [86400, 'days', 'd'], h: [3600, 'hours', 'h'], m: [60, 'min', 'm'], s: [1, 'sec', 's'] };
    const parts = want.filter((u) => SIZE[u]).map((u) => { const [n, long, short] = SIZE[u]!; const v = Math.floor(s / n); s -= v * n; return { v, long, short }; });
    const inline = this.variant === 'inline';
    if (this.remaining === 0 && this.#done) return html`<span part="base"><slot>${parts.map((p) => `0${p.short}`).join(' ')}</slot></span>`;
    // Announced text changes once a minute.
    const mins = Math.ceil(this.remaining / 60000);
    const spoken = `${this.label ? `${this.label} ` : ''}${mins >= 1440 ? `${Math.floor(mins / 1440)} days ${Math.floor((mins % 1440) / 60)} hours` : mins >= 60 ? `${Math.floor(mins / 60)} hours ${mins % 60} minutes` : `${mins} minutes`}`;
    return html`<span class="pm-countdown" part="base" data-size=${this.size ?? nothing} data-variant=${this.variant ?? nothing} role="timer" aria-label=${spoken}>
      ${parts.map((p) => html`<span class="pm-countdown-unit" aria-hidden="true"><span class="pm-countdown-value">${inline ? p.v : String(p.v).padStart(2, '0')}</span><span class="pm-countdown-label">${inline ? p.short : p.long}</span></span>`)}
    </span>`;
  }
}

defineElement('pm-countdown', PmCountdown);

declare global {
  interface HTMLElementTagNameMap {
    'pm-countdown': PmCountdown;
  }
}
