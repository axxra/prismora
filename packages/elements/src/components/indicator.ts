import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { countLabel, formatCount } from '../count';
import indicatorCss from '../styles/indicator';

/**
 * Count or dot on the corner of an icon, button or avatar: unread notifications, messages, cart items, status.
 *
 * Wraps one element. `count` shows a number (`max` caps it: 120 → "99+"); `dot` shows a dot instead. Nothing shows
 * at 0 unless `show-zero`. The badge is visual; its meaning reaches screen readers as the wrapped control's
 * description, from `label` (`{count}` is filled in), e.g. "Notifications, 3 unread". `live` also announces changes.
 * @tag pm-indicator
 * @slot - The element to decorate (one).
 * @csspart badge - The count or dot.
 * @example <pm-indicator count="3" label="{count} unread"><pm-button variant="ghost" icon icon-start="bell" label="Notifications"></pm-button></pm-indicator>
 */
export class PmIndicator extends PmElement {
  static override componentName = 'indicator';
  static override styles = [...PmElement.styles, indicatorCss, css`:host { display: inline-flex; vertical-align: middle; } :host([hidden]) { display: none; }`];
  static override properties: PropertyDeclarations = {
    count: { type: Number, reflect: true }, max: { type: Number }, dot: { type: Boolean, reflect: true }, showZero: { type: Boolean, attribute: 'show-zero' },
    placement: { reflect: true }, label: {}, pulse: { type: Boolean, reflect: true }, live: { type: Boolean }, size: { reflect: true },
    overlap: { reflect: true },
  };
  /** Number to show. */
  declare count?: number | undefined;
  /** Highest number shown before "+" (default 99; 0 = no cap). */
  declare max: number;
  /** Show a dot instead of a number (with or without `count`). */
  declare dot: boolean;
  /** Keep showing the badge when `count` is 0. */
  declare showZero: boolean;
  /** Corner: top-end (default), top-start, bottom-end or bottom-start. */
  declare placement?: 'top-end' | 'top-start' | 'bottom-end' | 'bottom-start' | undefined;
  /** Screen reader description; `{count}` is filled in (default "{count} new", or "New" for a dot). */
  declare label?: string | undefined;
  /** Pulse to draw attention (off when the user prefers reduced motion). */
  declare pulse: boolean;
  /** Announce count changes politely to screen readers. */
  declare live: boolean;
  /** Badge size. */
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /**
   * What the badge sits on: `box` hangs it off the corner, `icon` puts it on the corner of the icon inside an icon
   * button (it stays inside the button), `circle` on the edge of a round avatar. Worked out from the wrapped
   * element when left off.
   */
  declare overlap?: 'box' | 'icon' | 'circle' | undefined;
  /** What the wrapped element was found to be. */
  #found: 'box' | 'icon' | 'circle' = 'box';
  #target?: HTMLElement | undefined;
  #announced = '';

  constructor() { super(); this.max = 99; this.dot = false; this.showZero = false; this.pulse = false; this.live = false; }

  get #visible() { return this.dot ? this.count === undefined || this.count > 0 || this.showZero : this.count !== undefined && (this.count > 0 || this.showZero); }
  get #description() {
    if (!this.#visible) return '';
    return countLabel(this.label ?? (this.dot && this.count === undefined ? 'New' : '{count} new'), this.count, this.max);
  }

  /** The element that receives focus: a component's inner control (shadow DOM), or the slotted element itself. */
  async #describe() {
    const el = this.querySelector<HTMLElement>(':scope > *');
    if (!el) return;
    const found = el.matches('pm-button[icon], .pm-button[data-icon], .pm-app-bar-btn') ? 'icon' : el.matches('pm-avatar:not([shape="square"]), .pm-avatar:not([data-shape="square"])') ? 'circle' : 'box';
    if (found !== this.#found) { this.#found = found; this.requestUpdate(); }
    await (el as HTMLElement & { updateComplete?: Promise<unknown> | undefined }).updateComplete;
    const target = el.shadowRoot?.querySelector<HTMLElement>('button, a[href], input, [tabindex]:not([tabindex="-1"])') ?? el;
    if (this.#target && this.#target !== target) this.#target.removeAttribute('aria-description');
    this.#target = target;
    const d = this.#description;
    if (d) target.setAttribute('aria-description', d); else target.removeAttribute('aria-description');
  }

  override disconnectedCallback() { super.disconnectedCallback(); this.#target?.removeAttribute('aria-description'); this.#target = undefined; }

  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    void this.#describe();
  }

  override render() {
    const text = this.dot ? '' : formatCount(this.count, this.max);
    const desc = this.#description;
    const announce = this.live && this.hasUpdated && desc !== this.#announced ? desc : '';
    this.#announced = desc;
    return html`<span class="pm-indicator" data-placement=${this.placement ?? nothing} data-overlap=${this.overlap ?? this.#found}>
      <slot @slotchange=${() => void this.#describe()}></slot>
      <span class="pm-indicator-badge" part="badge" aria-hidden="true" data-tone=${this.themedValue('tone') ?? 'danger'} data-size=${this.size ?? nothing}
        ?data-dot=${this.dot} ?data-pulse=${this.pulse} ?hidden=${!this.#visible}>${text}</span>
    </span>${this.live ? html`<span class="pm-visually-hidden" role="status">${announce}</span>` : nothing}`;
  }
}

defineElement('pm-indicator', PmIndicator);

declare global {
  interface HTMLElementTagNameMap {
    'pm-indicator': PmIndicator;
  }
}
