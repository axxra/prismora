import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { beforePaint } from '../look';
import { regionSheet, transitionSheet } from '../transition-sheet';
import collapsibleCss from '../styles/collapsible';
import { Presence, type TransitionEvents, type TransitionName } from '../transition';
import { arrowIcon } from '../named-icon';
import { DOWN } from '../shapes';
import { cssValue } from '../css-value';

export interface PmCollapsibleEvents extends TransitionEvents { 'pm-toggle': { open: boolean }; 'pm-open': void; 'pm-close': void }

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
 * @fires pm-open-start - It is opening (`detail.waitUntil(promise)` holds the end).
 * @fires pm-open-end - It has opened and its transition has finished.
 * @fires pm-close-start - It is closing: its content stays on screen while its exit runs.
 * @fires pm-close-end - It has closed, after its exit transition.
 * @fires pm-toggle - Before it opens or closes (cancelable). `detail.open` is the new state.
 * @fires pm-open - Opened.
 * @fires pm-close - Closed.
 * @csspart trigger - The button.
 * @csspart content - The part that opens.
 * @example <pm-collapsible heading="Advanced options"><pm-switch label="Use a proxy"></pm-switch></pm-collapsible>
 */
export class PmCollapsible extends PmElement<PmCollapsibleEvents> {
  static override componentName = 'collapsible';
  static override styles = [...PmElement.styles, transitionSheet, regionSheet, collapsibleCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = {
    open: { type: Boolean, reflect: true }, heading: {}, disabled: { type: Boolean, reflect: true },
    previewSize: { attribute: 'preview-size' }, moreLabel: { attribute: 'more-label' }, lessLabel: { attribute: 'less-label' },
    transition: { reflect: true },
    _fits: { state: true },
  };
  /**
   * How it opens and closes: `expand` (unset: to its height), `none`, `fade`, `scale`, `slide-up`, `slide-down`,
   * `slide-start`, `slide-end` (the height changes at once, the content moves) or `custom`.
   */
  declare transition?: TransitionName | undefined;
  /** Closed, but still on screen while its exit runs. */
  #leaving = false;
  #presence = new Presence(this, {
    surface: () => this.renderRoot?.querySelector('.pm-collapsible'),
    name: () => this.transition ?? 'expand',
    parts: () => this.renderRoot?.querySelectorAll('.pm-collapsible-body, .pm-collapsible-inner') ?? [],
  });
  /** Open. Setting it opens or closes it (without `pm-toggle`). */
  declare open: boolean;
  /** Text of the button. */
  declare heading?: string | undefined;
  /** The button does nothing. */
  declare disabled: boolean;
  /** Height of the part that stays visible while closed, e.g. `6rem`. Turns on the "Show more" layout. */
  declare previewSize?: string | undefined;
  /** Button text while closed, with `preview-size` (default "Show more"). */
  declare moreLabel?: string | undefined;
  /** Button text while open, with `preview-size` (default "Show less"). */
  declare lessLabel?: string | undefined;
  declare _fits: boolean;

  #ro?: ResizeObserver | undefined;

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
  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    // Closed: it keeps its open look under data-closing until the exit has run (the preview layout has none).
    if (changed.has('open') && changed.get('open') === true && !this.open && !this.previewSize) this.#leaving = true;
    if (this.open) this.#leaving = false;
  }
  protected override updated(changed: PropertyValues<this>) {
    // Opened and closed again before it was drawn, nothing opened.
    if (changed.get('open') === !this.open) {
      this.emit(this.open ? 'pm-open' : 'pm-close');
      if (this.open) { this.#presence.cancel(); void this.#presence.opened(); }
      else if (this.#leaving) void this.#presence.close(() => { this.#leaving = false; this.requestUpdate(); });
    }
    const inner = this.renderRoot.querySelector('.pm-collapsible-inner');
    if (!this.previewSize || !inner || typeof ResizeObserver !== 'function') { this.#ro?.disconnect(); this.#ro = undefined; return; }
    // The text may have become short while it was open: then nothing that is observed changes its size now.
    if (changed.get('open')) beforePaint(this, this.#look);
    if (this.#ro) return;
    // The preview, and the whole content in it (the slot is a box there), whatever comes into it and leaves it.
    this.#ro = new ResizeObserver(() => this.#look()?.());
    this.#ro.observe(inner);
    for (const content of inner.children) this.#ro.observe(content);
  }
  /** Closed: content that is no taller than the preview is not cut, so it has no button. */
  #look = () => {
    const inner = this.open || !this.previewSize ? null : this.renderRoot.querySelector('.pm-collapsible-inner');
    const fits = inner && inner.scrollHeight <= inner.clientHeight + 1;
    return fits === null ? undefined : () => { this._fits = fits; };
  };

  /** Focus moved into the part that is cut off (Tab, or find in page): open, so it is not hidden. */
  #focusIn = () => { if (this.previewSize && !this.open && !this._fits) this.open = true; };

  override render() {
    const preview = !!this.previewSize;
    const trigger = html`<button type="button" class="pm-collapsible-trigger" part="trigger" aria-expanded=${this.open ? 'true' : 'false'} aria-controls="body"
      ?disabled=${this.disabled} @click=${() => this.toggle()}>${preview
        ? html`<span>${this.open ? (this.lessLabel ?? translate(this, 'Show less')) : (this.moreLabel ?? translate(this, 'Show more'))}</span>`
        : html`<slot name="trigger">${this.heading}</slot>`}${arrowIcon(DOWN, 'pm-collapsible-chevron')}</button>`;
    const body = html`<div class="pm-collapsible-body" id="body" part="content"><div class="pm-collapsible-inner" ?inert=${!preview && !this.open} @focusin=${this.#focusIn}><slot></slot></div></div>`;
    return html`<div class="pm-collapsible" ?data-open=${this.open || this.#leaving} data-transition=${this.transition ?? 'expand'} ?data-preview=${preview} ?data-fits=${preview && this._fits}
      style=${preview ? `--_preview:${cssValue(this.previewSize ?? '')}` : nothing}>${preview ? [body, trigger] : [trigger, body]}</div>`;
  }
}

defineElement('pm-collapsible', PmCollapsible);

declare global {
  interface HTMLElementTagNameMap {
    'pm-collapsible': PmCollapsible;
  }
}
