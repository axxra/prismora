import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { slotState } from '../slot';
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
  static override styles = [...PmElement.styles, toneCss, indicatorCss, css`:host { display: inline-flex; vertical-align: middle; }`];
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
  #target?: Element | undefined;
  #description = '';

  constructor() { super(); this.max = 99; this.dot = false; this.showZero = false; this.pulse = false; this.live = false; }

  /** The element that receives focus: a component's inner control (shadow DOM), or the slotted element itself. */
  protected override async updated(changed: PropertyValues<this>) {
    super.updated(changed);
    const el = this.firstElementChild;
    if (!el) return this.#describe();
    // Slot assignment can precede registration. Upgrading the child does not fire slotchange.
    if (!el.matches(':defined') && el !== this.#target) {
      const ref = new WeakRef(this);
      void customElements.whenDefined(el.localName).then(() => ref.deref()?.requestUpdate());
    }
    await (el as Element & { updateComplete?: Promise<unknown> | undefined }).updateComplete;
    if (!this.isConnected || el !== this.firstElementChild) return;
    this.#describe(el.shadowRoot?.querySelector('button, a[href], input, [tabindex]:not([tabindex="-1"])') ?? el);
  }

  #describe(target?: Element) {
    if (this.#target && this.#target !== target) this.#target.ariaDescription = null;
    this.#target = target;
    if (target) target.ariaDescription = this.#description || null;
  }

  override disconnectedCallback() { super.disconnectedCallback(); this.#describe(); }

  override render() {
    const child = slotState(this, () => this.firstElementChild);
    const el = child.value;
    const corner = this.overlap ?? (el?.matches('pm-button[icon], .pm-button[data-icon], .pm-app-bar-btn') ? 'icon' : el?.matches('pm-avatar:not([shape="square"]), .pm-avatar:not([data-shape="square"])') ? 'circle' : 'box');
    const text = this.dot ? '' : formatCount(this.count, this.max);
    const visible = this.count === undefined ? this.dot : this.count > 0 || this.showZero;
    const desc = visible ? countLabel(this.label ?? (this.count === undefined ? translate(this, 'New') : translate(this, '{count} new')), this.count, this.max) : '';
    const announce = this.live && this.hasUpdated && desc !== this.#description ? desc : '';
    this.#description = desc;
    return html`<span class="pm-indicator" data-placement=${this.placement ?? nothing} data-overlap=${corner}>
      <slot @slotchange=${child.changed}></slot>
      <span class="pm-indicator-badge" part="badge" aria-hidden="true" data-tone=${this.themedValue('tone') ?? 'danger'} data-size=${this.size ?? nothing}
        ?data-dot=${this.dot} ?data-pulse=${this.pulse} ?hidden=${!visible}>${text}</span>
    </span>${this.live ? html`<span class="pm-visually-hidden" role="status">${announce}</span>` : nothing}`;
  }
}

defineElement('pm-indicator', PmIndicator);

declare global {
  interface HTMLElementTagNameMap {
    'pm-indicator': PmIndicator;
  }
}
