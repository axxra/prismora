import { css, html, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import skeletonCss from '../styles/skeleton';

/**
 * Loading placeholder.
 * @tag pm-skeleton
 * @example <pm-skeleton shape="text" lines="3"></pm-skeleton>
 */
export class PmSkeleton extends PmElement {
  static override componentName = 'skeleton';
  static override styles = [...PmElement.styles, skeletonCss, css`:host { display: block; }`];
  static override properties: PropertyDeclarations = { shape: { reflect: true }, lines: { type: Number }, width: {}, height: {} };
  declare shape?: 'rect' | 'text' | 'circle';
  /** Number of text lines to imitate. */
  declare lines: number;
  /** Width as a CSS length, e.g. "12rem" or "60%". */
  declare width?: string;
  /** Height as a CSS length. */
  declare height?: string;
  constructor() {
    super();
    this.lines = 1;
  }
  override render() {
    const style = `${this.width ? `inline-size:${this.width};` : ''}${this.height ? `block-size:${this.height};` : ''}`;
    return html`<div aria-hidden="true">
      ${Array.from({ length: this.lines }, (_, i) => html`<span part="base" class="pm-skeleton" data-shape=${ifDefined(this.shape)}
        style=${this.shape === 'text' && i === this.lines - 1 && this.lines > 1 ? 'inline-size:60%' : style}></span>`)}
    </div>`;
  }
}

defineElement('pm-skeleton', PmSkeleton);
