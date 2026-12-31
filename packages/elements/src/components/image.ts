import { closestTarget } from '../id-ref';
import type { On } from '../listener';
import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import imageCss from '../styles/image';
import './zoom';
import { lineIcon } from '../named-icon';
import { CLOSE } from '../shapes';
import { openModal } from '../top-layer';
import { cssValue } from '../css-value';

export interface PmImageEvents {
  'pm-load': void;
  'pm-error': void;
}

/** How wide the widest file of a `srcset` is. A picture laid out as wide is that file, on every screen. */
const widestOf = (srcset = '') => Math.max(0, ...Array.from(srcset.matchAll(/\s(\d+)w\b/g), ([, width]) => Number(width)));

/**
 * Image with a fixed ratio (no layout shift), a placeholder while it loads, a fallback when it fails, and optional
 * click-to-zoom.
 *
 * `zoomable` opens the image in a full-screen view where it zooms and pans (`pm-zoom`: pinch, wheel, buttons, keys).
 * With `srcset` that view loads its widest file, once it is opened.
 *
 * Lazy by default; set `loading="eager"` for images visible on first paint.
 * @tag pm-image
 * @slot fallback - Shown when the image cannot load (default: the alt text).
 * @fires pm-load - The image loaded. Like the `load` of an `<img>` it does not bubble: listen on the element.
 * @fires pm-error - The image failed to load. It does not bubble.
 * @csspart img - The `<img>`.
 * @csspart fallback - What stands in the place of a picture that did not load.
 * @csspart zoom - The button over the picture that shows it larger.
 * @example <pm-image src="/photos/desk.jpg" alt="A desk with a laptop" ratio="16/9" zoomable></pm-image>
 */
export class PmImage extends PmElement<PmImageEvents> {
  static override componentName = 'image';
  static override styles = [...PmElement.styles, buttonCss, imageCss, css`:host { display: block; min-inline-size: 0; }`];
  static override properties: PropertyDeclarations = {
    src: {}, alt: {}, ratio: { reflect: true }, fit: { reflect: true }, loading: {}, srcset: {}, sizes: {}, width: {}, height: {},
    zoomable: { type: Boolean }, _state: { state: true },
  };
  /** Image address. */
  declare src?: string | undefined;
  /** Describe the image; leave empty (`alt=""`) for decoration. */
  declare alt?: string | undefined;
  /** Width / height, e.g. "16/9", "1/1", "4/3". Without it the image keeps its own ratio. */
  declare ratio?: string | undefined;
  /** cover (default: fill and crop) or contain (show everything). */
  declare fit?: 'cover' | 'contain' | undefined;
  /** lazy (default) or eager. */
  declare loading?: 'lazy' | 'eager' | undefined;
  /** Candidate images for different screen densities and widths (as on `<img>`). */
  declare srcset?: string | undefined;
  /** Layout width hints for `srcset` (as on `<img>`). */
  declare sizes?: string | undefined;
  /** Intrinsic width in pixels; with `height` it reserves space when no `ratio` is set. */
  declare width?: string | undefined;
  /** Intrinsic height in pixels. */
  declare height?: string | undefined;
  /** Click or press Enter to view the image full screen. */
  declare zoomable?: boolean | undefined;
  /** Not set: a picture in the HTML of a server, which shows as it comes, before the script and after it. */
  declare _state?: 'loading' | 'loaded' | 'error' | undefined;

  protected override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    if (this.hasUpdated ? changed.has('src') || (changed.has('srcset') && this._state === 'error') : !this.blind && !this.shadowRoot?.querySelector('img')) this._state = 'loading';
  }
  protected override firstUpdated() {
    // Cached images can finish before the listeners attach.
    const img = this.renderRoot.querySelector('img');
    if (img?.complete && img.naturalWidth) this._state = 'loaded';
  }

  #zoom() {
    const dialog = this.renderRoot.querySelector<HTMLDialogElement>('dialog');
    if (dialog) openModal(dialog);
  }

  /** The image zooms and pans inside the view (pm-zoom); a click around it, or on Close, closes the view. */
  #lightboxClick = (e: On<HTMLDialogElement>) => {
    const dialog = e.currentTarget;
    if (e.target === dialog || closestTarget(e, '.pm-lightbox-close')) dialog.close();
  };

  /** For this element alone, as the events of an `<img>`: a table with a picture in a cell has a `pm-load` of its own. */
  #done(state: 'loaded' | 'error', event: 'pm-load' | 'pm-error') {
    this._state = state;
    this.emit(event, undefined, { bubbles: false, composed: false });
  }

  override render() {
    // What stands in for a picture that failed takes the room that was kept for it.
    const ratio = this.ratio?.replaceAll(':', '/') || (this._state === 'error' && this.width && this.height ? `${this.width}/${this.height}` : '');
    const style = `${ratio ? `--pm-ratio:${cssValue(ratio)};` : ''}${this.fit ? `--pm-image-fit:${cssValue(this.fit)};` : ''}`;
    const widest = widestOf(this.srcset);
    // `sizes`, `srcset`, `src`, in this order: WebKit chooses a file with each of them that is set, and loads all it chose.
    return html`<div class="pm-image" part="base" data-state=${this._state ?? nothing} style=${style || nothing}>
      ${this._state === 'error'
        ? html`<div class="pm-image-fallback" part="fallback" role=${this.alt ? 'img' : nothing} aria-label=${this.alt || nothing}><slot name="fallback">${this.alt ?? ''}</slot></div>`
        : html`<img part="img" alt=${this.alt ?? ''} loading=${this.loading ?? 'lazy'} decoding="async" sizes=${ifDefined(this.sizes)} srcset=${ifDefined(this.srcset)} src=${ifDefined(this.src)}
            width=${ifDefined(this.width)} height=${ifDefined(this.height)}
            @load=${() => this.#done('loaded', 'pm-load')} @error=${() => this.#done('error', 'pm-error')} />`}
      ${this.zoomable && this._state === 'loaded' ? html`<button type="button" class="pm-image-zoom" part="zoom" aria-label=${translate(this, 'View larger: {label}', { label: this.alt || translate(this, 'image') })} @click=${this.#zoom}></button>
        <dialog class="pm-lightbox" aria-label=${this.alt || translate(this, 'Image')} @click=${this.#lightboxClick}>
          <pm-zoom label=${this.alt || translate(this, 'Image')} max="6"><img loading=${this.srcset ? 'lazy' : nothing} sizes=${widest ? `${widest}px` : nothing} srcset=${ifDefined(this.srcset)} src=${ifDefined(this.src)} alt=${this.alt ?? ''} /></pm-zoom>
          <button type="button" class="pm-button pm-lightbox-close" data-variant="ghost" data-icon aria-label=${translate(this, 'Close')}>${lineIcon(CLOSE)}</button>
        </dialog>` : nothing}
    </div>`;
  }
}

defineElement('pm-image', PmImage);

declare global {
  interface HTMLElementTagNameMap {
    'pm-image': PmImage;
  }
}
