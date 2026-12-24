import { defaultMessage } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import alertCss from '../styles/alert';
import { lineIcon, namedIcon } from '../named-icon';
import { CLOSE, toneShape } from '../shapes';

export interface PmAlertEvents { 'pm-dismiss': void }

/**
 * Inline alert / callout. Not a live region by default; set `live` for dynamic messages.
 * @tag pm-alert
 * @slot icon - Custom icon (default depends on tone).
 * @slot - Body.
 * @slot actions - Trailing actions.
 * @fires pm-dismiss - When the close button is pressed (cancelable).
 * @example <pm-alert tone="warning" heading="Heads up">Your trial ends in 3 days.</pm-alert>
 * @example <pm-alert tone="info" heading="Before you import"><ul><li>Export your contacts as CSV.</li><li>Keep the header row.</li><li>Use one row per contact.</li></ul></pm-alert>
 */
export class PmAlert extends PmElement<PmAlertEvents> {
  static override componentName = 'alert';
  static override styles = [...PmElement.styles, buttonCss, alertCss, css`:host { display: block; } :host([variant="solid"]) { --pm-sf-neutral: var(--pm-color-neutral-soft); }`]; // surface: fixed, a soft button on the solid colour is not see-through
  static override properties: PropertyDeclarations = { icon: { reflect: true }, heading: {}, variant: { reflect: true }, dismissible: { type: Boolean }, live: { type: Boolean }, dismissLabel: { attribute: 'dismiss-label' } };
  /** Registered icon name (see `registerIcons`); an `icon` slot overrides it. */
  declare icon?: string | undefined;
  /** Title above the body. */
  declare heading?: string | undefined;
  /** Look: `soft`, `solid` or `outline`. */
  declare variant?: 'soft' | 'solid' | 'outline' | undefined;
  /** Show a close button; the alert hides itself and fires `pm-dismiss`. */
  declare dismissible?: boolean | undefined;
  /** Announce the alert to screen readers when it appears (role="alert"). */
  declare live?: boolean | undefined;
  /** Accessible name of the close button (default "Dismiss"). */
  declare dismissLabel: string;

  constructor() { super(); this.dismissLabel = 'Dismiss'; }

  /** Text of your own in place of a tone's icon, by tone. */
  static icons: Record<string, string> = {};

  override render() {
    const tone = this.themedValue('tone') ?? 'info';
    return html`<div part="base" class="pm-alert" data-variant=${ifDefined(this.variant)} role=${this.live ? (tone === 'danger' ? 'alert' : 'status') : nothing}>
      <span class="pm-alert-icon" aria-hidden="true"><slot name="icon">${this.icon ? namedIcon(this.icon) : PmAlert.icons[tone] ?? lineIcon(toneShape(tone))}</slot></span>
      ${this.heading ? html`<div class="pm-alert-title" part="title">${this.heading}</div>` : nothing}
      <div class="pm-alert-body" part="body"><slot></slot></div>
      <div class="pm-alert-actions">
        <slot name="actions"></slot>
        ${this.dismissible
          ? html`<button class="pm-button" data-variant="ghost" data-size="xs" data-icon aria-label=${defaultMessage(this, 'dismiss-label', this.dismissLabel, 'Dismiss')} @click=${this.#dismiss}>${lineIcon(CLOSE)}</button>`
          : nothing}
      </div>
    </div>`;
  }

  #dismiss() {
    if (this.emit('pm-dismiss', undefined, { cancelable: true })) this.hidden = true;
  }
}

defineElement('pm-alert', PmAlert);

declare global {
  interface HTMLElementTagNameMap {
    'pm-alert': PmAlert;
  }
}
