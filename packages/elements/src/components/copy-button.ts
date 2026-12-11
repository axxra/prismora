import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';

export interface PmCopyButtonEvents {
  'pm-copy': { value: string };
  'pm-error': { error: unknown };
}

/**
 * Copies text to the clipboard and confirms it (visually and to screen readers).
 * @tag pm-copy-button
 * @fires pm-copy - After a successful copy.
 * @fires pm-error - Clipboard unavailable or denied.
 * @example <pm-copy-button value="bun add @prismora/elements"></pm-copy-button>
 */
export class PmCopyButton extends PmElement<PmCopyButtonEvents> {
  static override componentName = 'copy-button';
  static override styles = [...PmElement.styles, buttonCss, css`:host { display: inline-flex; vertical-align: middle; } .pm-button { gap: 0.4em; }`];
  static override properties: PropertyDeclarations = {
    value: {},
    for: {},
    label: {},
    copiedLabel: { attribute: 'copied-label' },
    variant: { reflect: true },
    size: { reflect: true },
    showLabel: { type: Boolean, attribute: 'show-label' },
    disabled: { type: Boolean, reflect: true },
    _copied: { state: true },
  };
  /** Text to copy. */
  declare value?: string;
  /** id of an element whose text (or value) is copied instead. */
  declare for?: string;
  declare label: string;
  /** Text shown (and announced) after copying. */
  declare copiedLabel: string;
  declare variant?: 'solid' | 'soft' | 'outline' | 'ghost';
  declare size?: 'xs' | 'sm' | 'md' | 'lg';
  /** Show the text label next to the icon. */
  declare showLabel: boolean;
  /** Not interactive. */
  declare disabled: boolean;
  declare _copied: boolean;
  #timer?: ReturnType<typeof setTimeout>;

  constructor() {
    super();
    this.label = 'Copy';
    this.copiedLabel = 'Copied';
    this.showLabel = false;
    this._copied = false;
  }

  override render() {
    const text = this._copied ? this.copiedLabel : this.label;
    const icon = this._copied
      ? html`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>`
      : html`<svg viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>`;
    return html`<button type="button" class="pm-button" part="base" data-variant=${this.variant ?? 'ghost'} data-tone=${this._copied ? 'success' : nothing}
      data-size=${this.size ?? 'sm'} ?data-icon=${!this.showLabel} ?disabled=${this.disabled} aria-label=${this.showLabel ? nothing : text} @click=${this.copy}>
      ${icon}${this.showLabel ? html`<span>${text}</span>` : nothing}
    </button><span class="pm-visually-hidden" aria-live="polite">${this._copied ? this.copiedLabel : ''}</span>`;
  }

  /** Copy now (also triggered by click). */
  async copy(): Promise<void> {
    let text = this.value ?? '';
    if (this.for) {
      const el = (this.getRootNode() as Document | ShadowRoot).getElementById?.(this.for) ?? document.getElementById(this.for);
      text = el && 'value' in el && typeof (el as HTMLInputElement).value === 'string' ? (el as HTMLInputElement).value : (el?.textContent ?? '');
    }
    try {
      await navigator.clipboard.writeText(text);
      this._copied = true;
      this.emit('pm-copy', { value: text });
      clearTimeout(this.#timer);
      this.#timer = setTimeout(() => (this._copied = false), 2000);
    } catch (error) {
      this.emit('pm-error', { error });
    }
  }
}

defineElement('pm-copy-button', PmCopyButton);

declare global {
  interface HTMLElementTagNameMap {
    'pm-copy-button': PmCopyButton;
  }
}
