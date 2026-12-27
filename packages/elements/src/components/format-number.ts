import { css, html, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import helpersCss from '../styles/helpers';
import { elementLocale } from '../locale';
import { reducedMotion } from '../reduced-motion';

/**
 * Formatted number: locale-aware decimal, currency, percent or compact ("1.2K") output, with an optional count-up
 * when it scrolls into view (skipped when the user prefers reduced motion).
 *
 * Screen readers always get the final value.
 * @tag pm-format-number
 * @example <pm-format-number value="48210" format="currency" currency="USD" count-up></pm-format-number>
 */
export class PmFormatNumber extends PmElement {
  static override componentName = 'format-number';
  // Paper has the number, whatever the screen has counted to.
  static override styles = [...PmElement.styles, helpersCss, css`:host { display: inline; }
    @media print { [aria-hidden] { display: none; } [aria-hidden] + span { display: contents; } }`];
  static override properties: PropertyDeclarations = {
    value: { type: Number, converter: Number }, format: {}, currency: {}, digits: { type: Number }, locale: {}, countUp: { type: Boolean, attribute: 'count-up' }, duration: { type: Number }, _shown: { state: true },
  };
  declare value: number;
  /** decimal (default), currency, percent (0.42 → 42%) or compact (1200 → 1.2K). */
  declare format?: 'decimal' | 'currency' | 'percent' | 'compact' | undefined;
  /** ISO currency code for `format="currency"` (default USD). */
  declare currency?: string | undefined;
  /** Fixed number of fraction digits. */
  declare digits?: number | undefined;
  /** BCP 47 locale; defaults to the nearest `lang` attribute, then the browser's. */
  declare locale?: string | undefined;
  /** Count up from zero when first visible, and between values afterwards. */
  declare countUp?: boolean | undefined;
  /** Animation length in ms (default 900). */
  declare duration?: number | undefined;
  declare _shown: number;
  #raf = 0;
  #seen = false;
  #io?: IntersectionObserver | undefined;

  constructor() { super(); this.value = 0; this._shown = 0; }

  /** The formatted final value. */
  get text() { return this.#fmt(this.value); }
  #fmt(n: number) {
    // Nothing to read where it is no number: a 0 would be a wrong one (see `takeAttribute`).
    if (Number.isNaN(n)) return '';
    const o: Intl.NumberFormatOptions = this.format === 'currency' ? { style: 'currency', currency: this.currency ?? 'USD' }
      : this.format === 'percent' ? { style: 'percent' } : this.format === 'compact' ? { notation: 'compact', maximumFractionDigits: 1 } : {};
    if (this.digits !== undefined) { o.minimumFractionDigits = this.digits; o.maximumFractionDigits = this.digits; }
    else if (this.format === 'currency' && Number.isInteger(this.value)) o.maximumFractionDigits = 0;
    try { return new Intl.NumberFormat(elementLocale(this, this.locale), o).format(n); } catch { return String(n); }
  }

  /** On paper stands the final value, also of a number that has not been on the screen. */
  #print = () => { cancelAnimationFrame(this.#raf); this.#seen = true; this._shown = this.value; this.settle(); };

  #run(from: number, to: number) {
    cancelAnimationFrame(this.#raf);
    if (!this.countUp || reducedMotion(this)) { this._shown = to; return; }
    const start = performance.now(); const ms = this.duration ?? 900;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / ms);
      const eased = 1 - (1 - t) ** 3;
      const v = from + (to - from) * eased;
      this._shown = t === 1 ? to : Number.isInteger(to) && Number.isInteger(from) ? Math.round(v) : v;
      if (t < 1) this.#raf = requestAnimationFrame(tick);
    };
    this.#raf = requestAnimationFrame(tick);
  }

  override connectedCallback() {
    super.connectedCallback();
    // Moved to another place while it counted, it has the number: nothing counts on.
    if (!this.countUp || this.#seen || typeof IntersectionObserver === 'undefined' || reducedMotion(this)) { this.#seen = true; this._shown = this.value; return; }
    addEventListener('beforeprint', this.#print);
    this.#io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting) || this.#seen) return;
      this.#seen = true; this.#io?.disconnect(); this.#run(0, this.value);
    });
    this.#io.observe(this);
  }
  override disconnectedCallback() { super.disconnectedCallback(); removeEventListener('beforeprint', this.#print); this.#io?.disconnect(); cancelAnimationFrame(this.#raf); }
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (changed.has('value') && this.#seen && this.hasUpdated) this.#run(this._shown, this.value);
    else if (changed.has('value') && (this.#seen || !this.countUp)) this._shown = this.value;
  }

  override render() {
    return html`<span class="pm-format-number" part="base"><span aria-hidden="true">${this.#fmt(this.#seen ? this._shown : this.countUp ? 0 : this.value)}</span><span class="pm-visually-hidden">${this.text}</span></span>`;
  }
}

defineElement('pm-format-number', PmFormatNumber);

declare global {
  interface HTMLElementTagNameMap {
    'pm-format-number': PmFormatNumber;
  }
}
