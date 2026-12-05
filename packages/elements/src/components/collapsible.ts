import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import collapsibleCss from '../styles/collapsible';

export interface PmCollapsibleEvents { 'pm-toggle': { open: boolean }; 'pm-open': void; 'pm-close': void }

/**
 * Collapsible: content that opens and closes under a heading, or a long text cut short with "Show more".
 *
 * With `heading` (or the `trigger` slot) it is one disclosure: a button that shows and hides the content. With
 * `preview-size` the start of the content stays visible, fades out at that height, and a "Show more" button under it
 * opens the rest; when the content is shorter than that, there is no button. For a group where one section closes
 * the others, use `<pm-accordion>`.
 * @tag pm-collapsible
 * @slot - The content.
 * @slot trigger - What the button shows, instead of `heading`.
 * @fires pm-toggle - Before it opens or closes (cancelable). `detail.open` is the new state.
 * @fires pm-open - Opened.
 * @fires pm-close - Closed.
 * @csspart trigger - The button.
 * @csspart content - The part that opens.
 * @example <pm-collapsible heading="Advanced options"><pm-switch label="Use a proxy"></pm-switch></pm-collapsible>
 */
export class PmCollapsible extends PmElement<PmCollapsibleEvents> {
  static override componentName = 'collapsible';
  static override styles = [...PmElement.styles, collapsibleCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = {
    open: { type: Boolean, reflect: true }, heading: {}, disabled: { type: Boolean, reflect: true },
    previewSize: { attribute: 'preview-size' }, moreLabel: { attribute: 'more-label' }, lessLabel: { attribute: 'less-label' },
    _fits: { state: true },
  };
  /** Open. Setting it opens or closes it (without `pm-toggle`). */
  declare open: boolean;
  /** Text of the button. */
  declare heading?: string;
  /** The button does nothing. */
  declare disabled: boolean;
  /** Height of the part that stays visible while closed, e.g. `6rem`. Turns on the "Show more" layout. */
  declare previewSize?: string;
  /** Button text while closed, with `preview-size` (default "Show more"). */
  declare moreLabel?: string;
  /** Button text while open, with `preview-size` (default "Show less"). */
  declare lessLabel?: string;
  declare _fits: boolean;

  #ro?: ResizeObserver;

  constructor() {
    super();
    this.open = false; this.disabled = false; this._fits = false;
  }

  /** Open it. */
  show() { this.#set(true); }
  /** Close it. */
  hide() { this.#set(false); }
  /** Open it when closed, close it when open. */
  toggle() { this.#set(!this.open); }

  #set(open: boolean) {
    if (open === this.open || !this.emit('pm-toggle', { open }, { cancelable: true })) return;
    this.open = open;
  }

  override disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
    this.#ro = undefined;
  }
  protected override updated(changed: PropertyValues<this>) {
    if (changed.has('open') && changed.get('open') !== undefined) this.emit(this.open ? 'pm-open' : 'pm-close', undefined, { cancelable: false });
    const inner = this.renderRoot.querySelector<HTMLElement>('.pm-collapsible-inner');
    if (!this.previewSize || !inner || typeof ResizeObserver !== 'function') { this.#ro?.disconnect(); this.#ro = undefined; return; }
    if (this.#ro) return;
    // Shorter than the preview: nothing is cut, so no button.
    this.#ro = new ResizeObserver(() => { if (!this.open) this._fits = inner.scrollHeight <= inner.clientHeight + 1; });
    this.#ro.observe(inner);
    for (const el of this.children) this.#ro.observe(el);
  }

  /** Focus moved into the part that is cut off (Tab, or find in page): open, so it is not hidden. */
  #focusIn = () => { if (this.previewSize && !this.open && !this._fits) this.open = true; };

  override render() {
    const preview = !!this.previewSize;
    const trigger = html`<button type="button" class="pm-collapsible-trigger" part="trigger" aria-expanded=${this.open ? 'true' : 'false'} aria-controls="body"
      ?disabled=${this.disabled} @click=${() => this.toggle()}>${preview
        ? html`<span>${this.open ? (this.lessLabel ?? 'Show less') : (this.moreLabel ?? 'Show more')}</span>`
        : html`<slot name="trigger">${this.heading}</slot>`}<svg class="pm-collapsible-chevron" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg></button>`;
    const body = html`<div class="pm-collapsible-body" id="body" part="content"><div class="pm-collapsible-inner" ?inert=${!preview && !this.open} @focusin=${this.#focusIn}><slot></slot></div></div>`;
    return html`<div class="pm-collapsible" ?data-open=${this.open} ?data-preview=${preview} ?data-fits=${preview && this._fits}
      style=${preview ? `--_preview:${this.previewSize}` : nothing}>${preview ? [body, trigger] : [trigger, body]}</div>`;
  }
}

defineElement('pm-collapsible', PmCollapsible);

declare global {
  interface HTMLElementTagNameMap {
    'pm-collapsible': PmCollapsible;
  }
}
