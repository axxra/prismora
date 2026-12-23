import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import buttonCss from '../styles/button';
import imageCss from '../styles/image';
import './zoom';
import { lineIcon } from '../named-icon';
import { CLOSE } from '../shapes';

export interface PmImageEvents {
  'pm-load': void;
  'pm-error': void;
}

/**
 * Image with a fixed ratio (no layout shift), a placeholder while it loads, a fallback when it fails, and optional
 * click-to-zoom.
 *
 * `zoomable` opens the image in a full-screen view where it zooms and pans (`pm-zoom`: pinch, wheel, buttons, keys).
 *
 * Lazy by default; set `loading="eager"` for images visible on first paint.
 * @tag pm-image
 * @slot fallback - Shown when the image cannot load (default: the alt text).
 * @fires pm-load - The image loaded.
 * @fires pm-error - The image failed to load.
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
  declare _state: 'loading' | 'loaded' | 'error';

  constructor() { super(); this._state = 'loading'; }

  protected override willUpdate(changed: Map<PropertyKey, unknown>) {
    super.willUpdate(changed as never);
    if (changed.has('src') && this.hasUpdated) this._state = 'loading';
  }
  protected override firstUpdated() {
    // Cached images can finish before the listeners attach.
    const img = this.renderRoot.querySelector('img');
    if (img?.complete && img.naturalWidth) this._state = 'loaded';
  }

  #zoom() { this.renderRoot.querySelector<HTMLDialogElement>('dialog')?.showModal(); }

  /** The image zooms and pans inside the view (pm-zoom); a click around it, or on Close, closes the view. */
  #lightboxClick = (e: Event) => {
    const dialog = e.currentTarget as HTMLDialogElement;
    if (e.target === dialog || (e.target as Element).closest?.('.pm-lightbox-close')) dialog.close();
  };

  override render() {
    const style = `${this.ratio ? `--pm-ratio:${this.ratio.replaceAll(':', '/')};` : ''}${this.fit ? `--pm-image-fit:${this.fit};` : ''}`;
    return html`<div class="pm-image" part="base" data-state=${this._state} style=${style || nothing}>
      ${this._state === 'error'
        ? html`<div class="pm-image-fallback" part="fallback" role=${this.alt ? 'img' : nothing} aria-label=${this.alt || nothing}><slot name="fallback">${this.alt ?? ''}</slot></div>`
        : html`<img part="img" src=${ifDefined(this.src)} alt=${this.alt ?? ''} loading=${this.loading ?? 'lazy'} decoding="async" srcset=${ifDefined(this.srcset)} sizes=${ifDefined(this.sizes)}
            width=${ifDefined(this.width)} height=${ifDefined(this.height)}
            @load=${() => { this._state = 'loaded'; this.emit('pm-load'); }} @error=${() => { this._state = 'error'; this.emit('pm-error'); }} />`}
      ${this.zoomable && this._state === 'loaded' ? html`<button type="button" class="pm-image-zoom" part="zoom" aria-label=${translate(this, 'View larger: {label}', { label: this.alt || translate(this, 'image') })} @click=${this.#zoom}></button>
        <dialog class="pm-lightbox" aria-label=${this.alt || translate(this, 'Image')} @click=${this.#lightboxClick}>
          <pm-zoom label=${this.alt || translate(this, 'Image')} max="6"><img src=${ifDefined(this.src)} alt=${this.alt ?? ''} /></pm-zoom>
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
