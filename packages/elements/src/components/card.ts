import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import surfaceCss from '../styles/surface';
import cardCss from '../styles/card';

/**
 * Card container that renders the active surface style.
 * @tag pm-card
 * @slot media - Full-bleed image/video at the top.
 * @slot header - Custom header (overrides heading/description).
 * @slot - Body.
 * @slot footer - Actions.
 * @csspart base - The card container.
 * @example <pm-card heading="Usage" description="Last 30 days" surface="glass">…</pm-card>
 */
export class PmCard extends PmElement {
  static override componentName = 'card';
  static override styles = [...PmElement.styles, surfaceCss, cardCss, css`:host { display: block; } .pm-card { block-size: 100%; }`];
  static override properties: PropertyDeclarations = {
    heading: {},
    description: {},
    size: { reflect: true },
    interactive: { type: Boolean, reflect: true },
  };
  declare heading?: string;
  declare description?: string;
  declare size?: 'sm' | 'md';
  /** Hover and press feedback for cards that act as one big link or button. */
  declare interactive?: boolean;

  override render() {
    const hasMedia = this.querySelector(':scope > [slot="media"]');
    const hasFooter = this.querySelector(':scope > [slot="footer"]');
    const hasHeader = this.querySelector(':scope > [slot="header"]');
    return html`<article part="base" class="pm-card" data-size=${ifDefined(this.size)} ?data-interactive=${this.interactive}>
      ${hasMedia ? html`<div class="pm-card-media"><slot name="media"></slot></div>` : nothing}
      ${hasHeader
        ? html`<header><slot name="header"></slot></header>`
        : this.heading || this.description
          ? html`<header>
              ${this.heading ? html`<div class="pm-card-title" part="title">${this.heading}</div>` : nothing}
              ${this.description ? html`<p class="pm-card-description" part="description">${this.description}</p>` : nothing}
            </header>`
          : nothing}
      <slot></slot>
      ${hasFooter ? html`<footer part="footer"><slot name="footer"></slot></footer>` : nothing}
    </article>`;
  }
}

defineElement('pm-card', PmCard);
