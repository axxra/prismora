import { defaultMessage, msg as translate } from '../messages';
import toneCss from '../styles/tone';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';

export interface PmShareButtonEvents {
  'pm-share': { url: string; method: 'share' | 'copy' };
  'pm-error': { error: unknown };
}

/**
 * Share button: opens the device's share sheet (phones, Safari, Edge) and copies the link where there is none.
 *
 * The page address is shared unless `url` is set. After a copy the button says so, visibly and to screen readers.
 * @tag pm-share-button
 * @fires pm-share - Shared or copied.
 * @fires pm-error - Sharing and copying both failed.
 * @csspart base - The button.
 * @example <pm-share-button share-title="Prismora" text="One seed, every theme."></pm-share-button>
 */
export class PmShareButton extends PmElement<PmShareButtonEvents> {
  static override componentName = 'share-button';
  static override styles = [...PmElement.styles, toneCss, buttonCss, css`:host { display: inline-flex; vertical-align: middle; } .pm-button { gap: 0.4em; }`];
  static override properties: PropertyDeclarations = {
    url: {}, shareTitle: { attribute: 'share-title' }, text: {}, label: {}, variant: { reflect: true }, size: { reflect: true }, iconOnly: { type: Boolean, attribute: 'icon-only' },
    disabled: { type: Boolean, reflect: true }, _copied: { state: true },
  };
  /** Address to share (default: this page). */
  declare url?: string | undefined;
  /** Title passed to the share sheet (default: the page title). */
  declare shareTitle?: string | undefined;
  /** Short text passed to the share sheet. */
  declare text?: string | undefined;
  /** Button text (default "Share"). */
  declare label: string;
  declare variant?: 'solid' | 'soft' | 'outline' | 'ghost' | undefined;
  declare size?: 'xs' | 'sm' | 'md' | 'lg' | undefined;
  /** Show only the icon; the label becomes the accessible name. */
  declare iconOnly: boolean;
  /** Not interactive. */
  declare disabled: boolean;
  declare _copied: boolean;
  #timer?: ReturnType<typeof setTimeout> | undefined;

  constructor() { super(); this.label = 'Share'; this.iconOnly = false; this.disabled = false; this._copied = false; }

  /** Share now (also triggered by click). */
  async share(): Promise<void> {
    const url = new URL(this.url || location.href, location.href).href;
    const data: ShareData = { url, title: this.shareTitle || document.title, ...(this.text ? { text: this.text } : {}) };
    if (navigator.share && (!navigator.canShare || navigator.canShare(data))) {
      try { await navigator.share(data); this.emit('pm-share', { url, method: 'share' }); return; }
      catch (error) { if ((error as DOMException)?.name === 'AbortError') return; }
    }
    try {
      await navigator.clipboard.writeText(url);
      this._copied = true;
      this.emit('pm-share', { url, method: 'copy' });
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => (this._copied = false), 2000);
    } catch (error) {
      this.emit('pm-error', { error });
    }
  }

  override render() {
    const text = this._copied ? translate(this, 'Link copied') : defaultMessage(this, 'label', this.label, 'Share');
    const icon = this._copied
      ? html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`
      : html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="18" cy="5" r="3"/><circle cx="6" cy="12" r="3"/><circle cx="18" cy="19" r="3"/><path d="M8.6 13.5l6.8 4M15.4 6.5l-6.8 4"/></svg>`;
    return html`<button type="button" class="pm-button" part="base" data-variant=${this.variant ?? 'outline'} data-tone=${this._copied ? 'success' : 'neutral'}
      data-size=${this.size ?? nothing} ?data-icon=${this.iconOnly} ?disabled=${this.disabled} aria-label=${this.iconOnly ? text : nothing} @click=${this.share}>
      ${icon}${this.iconOnly ? nothing : html`<span>${text}</span>`}
    </button><span class="pm-visually-hidden" aria-live="polite">${this._copied ? translate(this, 'Link copied') : ''}</span>`;
  }
}

defineElement('pm-share-button', PmShareButton);

declare global {
  interface HTMLElementTagNameMap {
    'pm-share-button': PmShareButton;
  }
}
