import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import { showFilled, slotHidden } from '../slot';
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
  static override styles = [...PmElement.styles, surfaceCss, cardCss, css`
    :host { display: block; }
    .pm-card { block-size: 100%; max-block-size: inherit; }
    ::slotted(:is(img, video)[slot="media"]) { display: block; inline-size: 100%; aspect-ratio: 16 / 9; object-fit: cover; }
  `];
  static override properties: PropertyDeclarations = {
    heading: {},
    description: {},
    size: { reflect: true },
    interactive: { type: Boolean, reflect: true },
  };
  declare heading?: string | undefined;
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
    // Streaming SSR sees the host before its children. Keep the same slot nodes when
    // hydrating, including a native fallback for a title overridden by a header slot.
    const shadow = this.hasAttribute('data-pm-ssr');
    const has = (name: string) => shadow || !!this.querySelector(`:scope > [slot="${name}"]`);
    const changed = shadow ? showFilled : this.#regions;
    const title = this.heading || this.description;
    const fallback = title ? html`
      ${this.heading ? html`<div class="pm-card-title" part="title">${this.heading}</div>` : nothing}
      ${this.description ? html`<p class="pm-card-description" part="description">${this.description}</p>` : nothing}
    ` : nothing;
    // A region that is not used leaves only its slot, hidden: something put in it later draws the region.
    const unused = (name: string) => html`<slot name=${name} hidden @slotchange=${this.#regions}></slot>`;
    return html`<article part="base" class="pm-card" data-size=${ifDefined(this.size)} ?data-interactive=${this.interactive}>
      ${has('media') ? html`<div class="pm-card-media" part="media" .hidden=${shadow && slotHidden(this, 'media')}><slot name="media" @slotchange=${changed}></slot></div>` : unused('media')}
      ${has('header')
        ? html`<header part="header" .hidden=${shadow && slotHidden(this, 'header', !!title)}><slot name="header" @slotchange=${changed}>${shadow ? fallback : nothing}</slot></header>`
        : html`${title ? html`<header part="header">${fallback}</header>` : nothing}${unused('header')}`}
      <div class="pm-card-body" part="body" .hidden=${slotHidden(this)}><slot @slotchange=${showFilled}></slot></div>
      ${has('footer') ? html`<footer part="footer" .hidden=${shadow && slotHidden(this, 'footer')}><slot name="footer" @slotchange=${changed}></slot></footer>` : unused('footer')}
    </article>`;
  }
}

defineElement('pm-card', PmCard);

declare global {
  interface HTMLElementTagNameMap {
    'pm-card': PmCard;
  }
}
