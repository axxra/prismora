import { msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import { transitionSheet } from '../transition-sheet';
import buttonCss from '../styles/button';
import bannerCss from '../styles/banner';
import { lineIcon, namedIcon } from '../named-icon';
import { CLOSE } from '../shapes';
import { showFilled, slotHidden } from '../slot';
import { Presence, type TransitionEvents, type TransitionName } from '../transition';
import { persisted } from '../utils/storage';

export interface PmBannerEvents extends TransitionEvents { 'pm-dismiss': void }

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
 * @fires pm-open-start - `show()` brought it back (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - It is shown and its transition has finished.
 * @fires pm-close-start - It is being dismissed: still on screen while its exit runs.
 * @fires pm-close-end - It is hidden, after its exit transition.
 * @example <pm-banner tone="info" icon="sparkles" dismissible>Version 2 is here. <a href="/changelog">See what changed</a></pm-banner>
 */
export class PmBanner extends PmElement<PmBannerEvents> {
  static override componentName = 'banner';
  static override styles = [...PmElement.styles, toneCss, transitionSheet, buttonCss, bannerCss, css`:host { display: block; } ::slotted(a) { color: var(--pm-tone-text-strong); font-weight: var(--pm-font-weight-semibold); text-underline-offset: 0.2em; } :host([variant="solid"]) { --pm-sf-neutral: var(--pm-color-neutral-soft); } :host([variant="solid"]) ::slotted(a) { color: inherit !important; } :host([sticky]) { position: sticky; inset-block-start: 0; z-index: 20; }`]; // surface: fixed, a soft button on the solid colour is not see-through
  static override properties: PropertyDeclarations = {
    icon: { reflect: true }, variant: { reflect: true }, dismissible: { type: Boolean }, sticky: { type: Boolean, reflect: true },
    storageKey: { attribute: 'storage-key' }, live: { type: Boolean }, transition: { reflect: true },
  };
  /** How it leaves when dismissed and comes back with `show()` (see the Transitions docs); unset, it fades. */
  declare transition?: TransitionName | undefined;
  #presence = new Presence(this, { surface: () => this.renderRoot?.querySelector('.pm-banner'), name: () => this.transition ?? 'fade' });
  /** Registered icon name (see `registerIcons`). */
  declare icon?: string | undefined;
  declare variant?: 'soft' | 'solid' | undefined;
  /** Show a close button. */
  declare dismissible?: boolean | undefined;
  /** Stay at the top of the page while scrolling. */
  declare sticky?: boolean | undefined;
  /** Remember the dismissal in localStorage under this key. */
  declare storageKey?: string | undefined;
  /** Announce to screen readers when it appears. */
  declare live?: boolean | undefined;

  /** The dismissal kept under `storage-key`: 1 once dismissed. */
  get #dismissed() { return this.storageKey ? persisted(`pm-banner:${this.storageKey}`, 0, { sync: false }) : undefined; }

  override connectedCallback() {
    super.connectedCallback();
    if (this.#dismissed?.get()) this.hidden = true;
  }

  #dismiss() {
    // The second press of a double click comes while it leaves.
    if (this.#presence.closing || !this.emit('pm-dismiss', undefined, { cancelable: true })) return;
    this.#dismissed?.set(1);
    void this.hide();
  }

  /** Hide it after its exit transition (what the close button does, without `pm-dismiss` or remembering it). */
  async hide(): Promise<void> {
    if (this.hidden) return;
    if (this.#presence.closing) { await this.#presence.left; return; }
    await this.#presence.close(() => { this.hidden = true; });
  }

  /** Show it again, entering from its closed look. */
  async show(): Promise<void> {
    const bar = this.renderRoot?.querySelector('.pm-banner');
    this.#presence.cancel();
    if (!this.hidden) return;
    bar?.setAttribute('data-closing', '');
    this.hidden = false;
    // Drawn once in its closed look, so taking that away runs its enter.
    if (bar) void getComputedStyle(bar).opacity;
    bar?.removeAttribute('data-closing');
    await this.#presence.opened();
  }

  override render() {
    return html`<div part="base" class="pm-banner" data-variant=${ifDefined(this.variant)} data-transition=${ifDefined(this.transition)} role=${this.live ? 'status' : nothing}>
      <span class="pm-banner-icon" aria-hidden="true" .hidden=${slotHidden(this, 'icon', !!this.icon)}><slot name="icon" @slotchange=${showFilled}>${this.icon ? namedIcon(this.icon) : nothing}</slot></span>
      <div class="pm-banner-body" part="body"><slot></slot></div>
      <div class="pm-banner-actions" .hidden=${slotHidden(this, 'actions')}><slot name="actions" @slotchange=${showFilled}></slot></div>
      ${this.dismissible ? html`<button type="button" class="pm-button pm-banner-close" data-variant="ghost" data-tone="neutral" data-size="xs" data-icon aria-label=${translate(this, 'Dismiss')} @click=${this.#dismiss}>${lineIcon(CLOSE)}</button>` : nothing}
    </div>`;
  }
}

defineElement('pm-banner', PmBanner);

declare global {
  interface HTMLElementTagNameMap {
    'pm-banner': PmBanner;
  }
}
