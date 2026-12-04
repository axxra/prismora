import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import bannerCss from '../styles/banner';
import { namedIcon } from '../named-icon';
import { showFilled } from '../slot';

export interface PmBannerEvents { 'pm-dismiss': void }

/**
 * Banner: a page-wide announcement bar above the content (maintenance, a new release, a trial ending, cookie notice).
 * For a message inside the page, use `<pm-alert>`.
 *
 * `dismissible` adds a close button; with `storage-key` the dismissal is remembered in this browser, so the banner
 * stays closed on the next visit. `sticky` keeps it at the top while scrolling.
 * @tag pm-banner
 * @slot - Message; links are styled.
 * @slot icon - Custom icon.
 * @slot actions - Buttons after the message.
 * @fires pm-dismiss - The close button was pressed (cancelable).
 * @example <pm-banner tone="info" icon="sparkles" dismissible>Version 2 is here. <a href="/changelog">See what changed</a></pm-banner>
 */
export class PmBanner extends PmElement<PmBannerEvents> {
  static override componentName = 'banner';
  static override styles = [...PmElement.styles, buttonCss, bannerCss, css`:host { display: block; } :host([hidden]) { display: none; } ::slotted(a) { color: var(--pm-tone-text-strong); font-weight: var(--pm-font-weight-semibold); text-underline-offset: 0.2em; } :host([variant="solid"]) ::slotted(a) { color: inherit !important; } :host([sticky]) { position: sticky; inset-block-start: 0; z-index: 20; }`];
  static override properties: PropertyDeclarations = {
    icon: { reflect: true }, variant: { reflect: true }, dismissible: { type: Boolean }, sticky: { type: Boolean, reflect: true },
    storageKey: { attribute: 'storage-key' }, live: { type: Boolean },
  };
  /** Registered icon name (see `registerIcons`). */
  declare icon?: string;
  declare variant?: 'soft' | 'solid';
  /** Show a close button. */
  declare dismissible?: boolean;
  /** Stay at the top of the page while scrolling. */
  declare sticky?: boolean;
  /** Remember the dismissal in localStorage under this key. */
  declare storageKey?: string;
  /** Announce to screen readers when it appears. */
  declare live?: boolean;

  override connectedCallback() {
    super.connectedCallback();
    try { if (this.storageKey && localStorage.getItem(`pm-banner:${this.storageKey}`)) this.hidden = true; } catch { /* storage blocked */ }
  }

  #dismiss() {
    if (!this.emit('pm-dismiss')) return;
    this.hidden = true;
    try { if (this.storageKey) localStorage.setItem(`pm-banner:${this.storageKey}`, '1'); } catch { /* storage blocked */ }
  }

  override render() {
    return html`<div part="base" class="pm-banner" data-variant=${ifDefined(this.variant)} role=${this.live ? 'status' : nothing}>
      <span class="pm-banner-icon" aria-hidden="true" ?hidden=${!this.icon && !this.querySelector(':scope > [slot="icon"]')}><slot name="icon" @slotchange=${() => this.requestUpdate()}>${this.icon ? namedIcon(this.icon) : nothing}</slot></span>
      <div class="pm-banner-body" part="body"><slot></slot></div>
      <div class="pm-banner-actions" hidden><slot name="actions" @slotchange=${showFilled}></slot></div>
      ${this.dismissible ? html`<button type="button" class="pm-button pm-banner-close" data-variant="ghost" data-tone="neutral" data-size="xs" data-icon aria-label="Dismiss" @click=${this.#dismiss}>✕</button>` : nothing}
    </div>`;
  }
}

defineElement('pm-banner', PmBanner);

declare global {
  interface HTMLElementTagNameMap {
    'pm-banner': PmBanner;
  }
}
