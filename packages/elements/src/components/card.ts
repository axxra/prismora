import { css, html, nothing, type PropertyDeclarations } from 'lit';
import type { On } from '../listener';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import { isSentence, sentence } from '../sentence';
import { showFilled, slotHidden, slotState } from '../slot';
import surfaceCss from '../styles/surface';
import cardCss from '../styles/card';

/**
 * Card container that renders the active surface style.
 * @tag pm-card
 *
 * Four regions, each drawn only when it is used: `media` (full width, clipped to the card's corners), the header
 * (`heading` and `description`, or your own in the `header` slot), the body and the `footer`. In a card with a
 * limited height the body scrolls and the header and footer stay where they are.
 * @slot media - Full-bleed image/video at the top.
 * @slot header - Custom header (overrides heading/description).
 * @slot - Body.
 * @slot footer - Actions.
 * @csspart base - The card container.
 * @csspart media - The box around the media.
 * @csspart header - The header.
 * @csspart title - The heading text.
 * @csspart description - The description text.
 * @csspart body - The body: the part that scrolls in a card with a limited height.
 * @csspart footer - The footer.
 * @example <pm-card heading="Usage" description="Last 30 days" surface="glass">…</pm-card>
 */
export class PmCard extends PmElement {
  static override componentName = 'card';
  static override styles = [...PmElement.styles, surfaceCss, cardCss, sentence, css`
    :host { display: block; }
    .pm-card { block-size: 100%; max-block-size: inherit; }
    ::slotted(pm-stat:only-child) { flex: 1 0 auto; }
    ::slotted(:is(img, video)[slot="media"]) { display: block; inline-size: 100%; aspect-ratio: 16 / 9; object-fit: cover; }
  `];
  static override properties: PropertyDeclarations = {
    heading: {},
    headingLevel: { type: Number, attribute: 'heading-level' },
    description: {},
    size: { reflect: true },
    interactive: { type: Boolean, reflect: true },
  };
  declare heading?: string | undefined;
  /** Level of the heading in the outline of the page, 1 to 6 (default 2). `0` for a card that is an item of a list: its heading is text then. */
  declare headingLevel?: number | undefined;
  declare description?: string | undefined;
  declare size?: 'sm' | 'md' | undefined;
  /** Hover and press feedback for cards that act as one big link or button. */
  declare interactive?: boolean | undefined;

  // Slot assignment also fires after the first draw. Only a region appearing or disappearing
  // changes this template. Replacing contents of an existing slot is the browser's job.
  #regions = (event: Event) => {
    const slot = event.currentTarget;
    if (!(slot instanceof HTMLSlotElement)) return;
    if (slot.hidden === !!slot.assignedElements().length) this.requestUpdate();
  };

  override render() {
    const has = (name: string) => this.blind || !!this.querySelector(`:scope > [slot="${name}"]`);
    const title = this.heading || this.description;
    const level = Math.min(6, this.headingLevel ?? 2);
    const text = slotState(this, () => !this.blind && isSentence(this));
    // A region that is not used leaves only its slot, hidden: something put in it later draws the region.
    const unused = (name: string) => html`<slot name=${name} hidden @slotchange=${this.#regions}></slot>`;
    return html`<article part="base" class="pm-card" data-size=${ifDefined(this.size)} ?data-interactive=${this.interactive}>
      ${has('media') ? html`<div class="pm-card-media" part="media"><slot name="media" @slotchange=${this.#regions}></slot></div>` : unused('media')}
      ${title || has('header') ? html`<header part="header"><slot name="header" @slotchange=${this.#regions}>${this.blind || !has('header') ? html`
        ${this.heading ? html`<div class="pm-card-title" part="title" role=${level > 0 ? 'heading' : nothing} aria-level=${level > 0 ? level : nothing}>${this.heading}</div>` : nothing}
        ${this.description ? html`<p class="pm-card-description" part="description">${this.description}</p>` : nothing}
      ` : nothing}</slot></header>` : unused('header')}
      <div class="pm-card-body" part="body" .hidden=${slotHidden(this)}><slot ?data-text=${text.value} @slotchange=${(e: On<HTMLSlotElement>) => { showFilled(e); text.changed(); }}></slot></div>
      ${has('footer') ? html`<footer part="footer"><slot name="footer" @slotchange=${this.#regions}></slot></footer>` : unused('footer')}
    </article>`;
  }
}

defineElement('pm-card', PmCard);

declare global {
  interface HTMLElementTagNameMap {
    'pm-card': PmCard;
  }
}
