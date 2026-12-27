import { endless } from '../attribute-properties';
import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { slotState } from '../slot';
import { countLabel, formatCount } from '../count';
import indicatorCss from '../styles/indicator';

const CONTROL = 'button, a[href], input, select, textarea, summary, [tabindex]:not([tabindex="-1"])';
/** Where the app's own description of a control waits while the badge's words stand behind it. */
const OWN = 'data-pm-description';

/**
 * Count or dot on the corner of an icon, button or avatar: unread notifications, messages, cart items, status.
 *
 * Wraps one element. `count` shows a number (`max` caps it: 120 → "99+"); `dot` shows a dot instead. Nothing shows
 * at 0 unless `show-zero`. The badge is visual; its meaning reaches screen readers as the wrapped control's
 * description (behind one of the control's own), or as text after an avatar or an icon, from `label` (`{count}` is
 * filled in), e.g. "Notifications, 3 unread". `live` also announces changes.
 * @tag pm-indicator
 * @slot - The element to decorate (one).
 * @csspart badge - The count or dot.
 * @example <pm-indicator count="3" label="{count} unread"><pm-button variant="ghost" icon icon-start="bell" label="Notifications"></pm-button></pm-indicator>
 */
export class PmIndicator extends PmElement {
  static override componentName = 'indicator';
  static override styles = [...PmElement.styles, toneCss, indicatorCss, css`:host { display: inline-flex; max-inline-size: 100%; vertical-align: middle; }`];
  static override properties: PropertyDeclarations = {
    count: { type: Number, reflect: true }, max: { type: Number, converter: endless }, dot: { type: Boolean, reflect: true }, showZero: { type: Boolean, attribute: 'show-zero' },
    placement: { reflect: true }, label: {}, pulse: { type: Boolean, reflect: true }, live: { type: Boolean }, size: { reflect: true },
    overlap: { reflect: true }, _beside: { state: true },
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
  /** No control can carry the description: it stands beside the badge as text that is read and not seen. */
  declare _beside: boolean;
  #target?: Element | undefined;
  #description = '';
  /** What the target's description was made here. */
  #said = '';

  constructor() { super(); this.max = 99; this.dot = false; this.showZero = false; this.pulse = false; this.live = false; this._beside = false; }

  protected override async updated(changed: PropertyValues<this>) {
    super.updated(changed);
    const el: (Element & { updateComplete?: Promise<unknown> | undefined }) | null = this.firstElementChild;
    if (!el) return this.#describe();
    // Slot assignment can precede registration. Upgrading the child does not fire slotchange.
    if (!el.matches(':defined') && el !== this.#target) {
      const ref = new WeakRef(this);
      void customElements.whenDefined(el.localName).then(() => ref.deref()?.requestUpdate());
    }
    await el.updateComplete;
    if (!this.isConnected || el !== this.firstElementChild) return;
    // The element that receives focus: a component's inner control (shadow DOM), or the slotted element itself. One that
    // points to a hint of its own is described by that alone.
    const control = el.matches(CONTROL) ? el : el.shadowRoot?.querySelector(CONTROL);
    this._beside = !control || control.hasAttribute('aria-describedby');
    this.#describe(this._beside ? undefined : control);
  }

  #describe(target?: Element | null) {
    if (this.#target && this.#target !== target) { this.#say(this.#target, ''); this.#target = undefined; }
    if (target) this.#say(target, this.#description);
    this.#target = target ?? undefined;
  }

  /** Puts `text` behind what the app says of its control, or takes it away again: the app's own words stay. */
  #say(el: Element, text: string) {
    const now = el.ariaDescription ?? '';
    // Kept on the element: a page may come back from a copy of its markup. What the app wrote since then counts.
    const own = el === this.#target && now !== this.#said ? now : el.getAttribute(OWN) ?? now;
    this.#said = [own, text].filter(Boolean).join(', ');
    if (text) el.setAttribute(OWN, own); else el.removeAttribute(OWN);
    if (now !== this.#said) el.ariaDescription = this.#said || null;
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
    // The words beside the badge give way to the ones that are announced: they are in the page once.
    return html`<span class="pm-indicator" data-placement=${this.placement ?? nothing} data-overlap=${corner}>
      <slot @slotchange=${child.changed}></slot>
      <span class="pm-indicator-badge" part="badge" aria-hidden="true" data-tone=${this.themedValue('tone') ?? 'danger'} data-size=${this.size ?? nothing}
        ?data-dot=${this.dot} ?data-pulse=${this.pulse} ?hidden=${!visible}>${text}</span>
    </span>${this._beside && desc && !announce ? html`<span class="pm-visually-hidden">${desc}</span>` : nothing}${this.live ? html`<span class="pm-visually-hidden" role="status">${announce}</span>` : nothing}`;
  }
}

defineElement('pm-indicator', PmIndicator);

declare global {
  interface HTMLElementTagNameMap {
    'pm-indicator': PmIndicator;
  }
}
