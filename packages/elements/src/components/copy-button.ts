import toneCss from '../styles/tone';
import { defaultMessage } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { HOST_ARIA, hostAria } from '../host-aria';
import { byId } from '../id-ref';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import { wholeLabel } from '../whole-label';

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
  static override shadowRootOptions = { ...PmElement.shadowRootOptions, delegatesFocus: true };
  // Copied: the tick pops in and draws itself (motion: enter), where motion may move.
  static override styles = [...PmElement.styles, toneCss, buttonCss, wholeLabel, css`.pm-button { gap: 0.4em; }
    .pm-copy-done { transition: scale var(--pm-duration-move) var(--pm-ease-bounce), opacity var(--pm-duration-fast);
      @starting-style { scale: calc(1 - 0.5 * var(--pm-motion-move, 1)); opacity: 0; } }
    .pm-copy-done path { stroke-dasharray: 1; stroke-dashoffset: 0; transition: stroke-dashoffset var(--pm-duration-move) var(--pm-ease-decelerate);
      @starting-style { stroke-dashoffset: var(--pm-motion-move, 1); } }`];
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
  declare value?: string | undefined;
  /** id of an element whose text (or value) is copied instead. */
  declare for?: string | undefined;
  declare label: string;
  /** Text shown (and announced) after copying. */
  declare copiedLabel: string;
  declare variant?: 'solid' | 'soft' | 'outline' | 'ghost' | undefined;
  declare size?: 'xs' | 'sm' | 'md' | 'lg' | undefined;
  /** Show the text label next to the icon. */
  declare showLabel: boolean;
  /** Not interactive. */
  declare disabled: boolean;
  declare _copied: boolean;
  #timer?: ReturnType<typeof setTimeout> | undefined;

  constructor() {
    super();
    this.label = 'Copy';
    this.copiedLabel = 'Copied';
    this.showLabel = false;
    this._copied = false;
  }

  static override get observedAttributes() { return [...super.observedAttributes, ...HOST_ARIA]; }
  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    super.attributeChangedCallback(name, old, value);
    if (HOST_ARIA.includes(name)) this.requestUpdate();
  }
  protected override updated(changed: PropertyValues<this>) {
    super.updated(changed);
    hostAria(this, this.renderRoot.querySelector('button'), this.showLabel ? '' : this.#text);
  }

  /** What it says now, on it or to a screen reader. */
  get #text() { return this._copied ? defaultMessage(this, 'copied-label', this.copiedLabel, 'Copied') : defaultMessage(this, 'label', this.label, 'Copy'); }

  override render() {
    const text = this.#text;
    const icon = this._copied
      ? html`<svg class="pm-copy-done" viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path pathLength="1" d="M5 12.5l4.5 4.5L19 7.5"/></svg>`
      : html`<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5.5A1.5 1.5 0 0 0 14.5 4h-9A1.5 1.5 0 0 0 4 5.5v9A1.5 1.5 0 0 0 5.5 16H8"/></svg>`;
    return html`<button type="button" class="pm-button" part="base" data-variant=${this.variant ?? 'ghost'} data-tone=${this._copied ? 'success' : nothing}
      data-size=${this.size ?? 'sm'} ?data-icon=${!this.showLabel} ?disabled=${this.disabled} aria-label=${this.showLabel ? nothing : text} @click=${this.copy}>
      ${icon}${this.showLabel ? html`<span>${text}</span>` : nothing}
    </button><span class="pm-visually-hidden" aria-live="polite">${this._copied ? text : ''}</span>`;
  }

  /** Copy now (also triggered by click). */
  async copy(): Promise<void> {
    let text = this.value ?? '';
    if (this.for) {
      const el = byId(this, this.for);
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
