import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import surfaceCss from '../styles/surface';
import cardCss from '../styles/card';

const bodyContent = (node: Node) => node.nodeType === 1 ? !('slot' in node && node.slot) : node.nodeType === 3 && !!node.textContent?.trim();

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
    const visible = slot.name ? !slot.hidden : !slot.parentElement?.hidden;
    const populated = slot.name ? !!slot.assignedElements().length : slot.assignedNodes().some(bodyContent);
    if (visible !== populated) this.requestUpdate();
  };

  override render() {
    const has = (name: string) => !!this.querySelector(`:scope > [slot="${name}"]`);
    // A region that is not used leaves only its slot, hidden: something put in it later draws the region.
    const unused = (name: string) => html`<slot name=${name} hidden @slotchange=${this.#regions}></slot>`;
    return html`<article part="base" class="pm-card" data-size=${ifDefined(this.size)} ?data-interactive=${this.interactive}>
      ${has('media') ? html`<div class="pm-card-media" part="media"><slot name="media" @slotchange=${this.#regions}></slot></div>` : unused('media')}
      ${has('header')
        ? html`<header part="header"><slot name="header" @slotchange=${this.#regions}></slot></header>`
        : html`${this.heading || this.description
          ? html`<header part="header">
              ${this.heading ? html`<div class="pm-card-title" part="title">${this.heading}</div>` : nothing}
              ${this.description ? html`<p class="pm-card-description" part="description">${this.description}</p>` : nothing}
            </header>`
          : nothing}${unused('header')}`}
      <div class="pm-card-body" part="body" ?hidden=${![...this.childNodes].some(bodyContent)}><slot @slotchange=${this.#regions}></slot></div>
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
