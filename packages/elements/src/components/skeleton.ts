import { css, html, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import skeletonCss from '../styles/skeleton';
import { cssValue } from '../css-value';

/**
 * Loading placeholder.
 * @tag pm-skeleton
 * @example <pm-skeleton shape="text" lines="3"></pm-skeleton>
 */
export class PmSkeleton extends PmElement {
  static override componentName = 'skeleton';
  // In a row it takes what is left, from 8rem on. That is the width of what is in it (::before) and not a flex basis, which
  // is a height in a column.
  static override styles = [...PmElement.styles, skeletonCss, css`:host { display: block; } :host(:not([shape="circle"])) { flex: 1 1 auto; min-inline-size: 4rem; } :host(:not([shape="circle"]))::before { content: ""; display: block; inline-size: 8rem; max-inline-size: 100%; } :host([shape="circle"]) { flex: none; }`];
  static override properties: PropertyDeclarations = { shape: { reflect: true }, lines: { type: Number }, width: {}, height: {} };
  declare shape?: 'rect' | 'text' | 'circle' | undefined;
  /** Number of text lines to imitate (at most 100). */
  declare lines: number;
  /** Width as a CSS length, e.g. "12rem" or "60%". */
  declare width?: string | undefined;
  /** Height as a CSS length. */
  declare height?: string | undefined;
  constructor() {
    super();
    this.lines = 1;
  }
  override render() {
    // A number that no page means (the count of what loads, by mistake) is not to draw for ever.
    const lines = this.lines >= 0 ? Math.min(100, this.lines) : 1;
    const style = `${this.width ? `inline-size:${cssValue(this.width)};` : ''}${this.height ? `block-size:${cssValue(this.height)};` : ''}`;
    return html`<div aria-hidden="true">
      ${Array.from({ length: lines }, (_, i) => html`<span part="base" class="pm-skeleton" data-shape=${ifDefined(this.shape)}
        style=${this.shape === 'text' && i === lines - 1 && lines > 1 ? 'inline-size:60%' : style}></span>`)}
    </div>`;
  }
}

defineElement('pm-skeleton', PmSkeleton);

declare global {
  interface HTMLElementTagNameMap {
    'pm-skeleton': PmSkeleton;
  }
}
