import { css, html, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';

/**
 * Groups buttons with joined edges.
 * @tag pm-button-group
 * @slot - `pm-button` elements.
 */
export class PmButtonGroup extends PmElement {
  static override properties: PropertyDeclarations = { label: {} };
  declare label?: string | undefined;
  // On neumorphic the group rises as one piece and its buttons sit flat in it (button.ts, sf-joined-shadow). When the
  // buttons do not fit in the width there is (large text on a phone), the last ones go to the next line; in a row of
  // other things it does not shrink for them (it did not before it could wrap), only to that width.
  static override styles = [...PmElement.styles, css`:host { display: inline-flex; flex-shrink: 0; max-inline-size: 100%; }
    [part='base'] { display: inline-flex; flex-wrap: wrap; max-inline-size: 100%; border-radius: var(--pm-radius-control); box-shadow: var(--pm-sf-line-raise); }`];

  override render() {
    return html`<div part="base" role="group" aria-label=${ifDefined(this.label)}>
      <slot @slotchange=${this.#mark}></slot>
    </div>`;
  }

  protected override firstUpdated() {
    if (this.hasAttribute('data-pm-ssr')) this.#mark();
  }

  #mark() {
    const items = this.renderRoot.querySelector('slot')?.assignedElements() ?? [];
    items.forEach((el, i) => {
      const pos = items.length === 1 ? null : i === 0 ? 'first' : i === items.length - 1 ? 'last' : 'middle';
      if (pos) el.setAttribute('data-group', pos);
      else el.removeAttribute('data-group');
    });
  }

}

defineElement('pm-button-group', PmButtonGroup);

declare global {
  interface HTMLElementTagNameMap {
    'pm-button-group': PmButtonGroup;
  }
}
