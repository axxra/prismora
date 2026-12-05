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
  declare label?: string;
  static override styles = [...PmElement.styles, css`:host { display: inline-flex; }
    /* On neumorphic the group rises as one piece and its buttons sit flat in it (button.ts, sf-joined-shadow). */
    [part='base'] { display: inline-flex; border-radius: var(--pm-radius-control, var(--pm-radius-md)); box-shadow: var(--pm-sf-line-raise); }`];

  override render() {
    return html`<div part="base" role="group" aria-label=${ifDefined(this.label)}>
      <slot @slotchange=${this.#mark}></slot>
    </div>`;
  }

  #mark(e: Event) {
    const items = (e.target as HTMLSlotElement).assignedElements();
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
