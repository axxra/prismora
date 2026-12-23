import { css, html, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import { afterTask, together, type Look } from '../look';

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
    [part='base'] { display: inline-flex; flex-wrap: wrap; max-inline-size: 100%; border-radius: var(--_corner, var(--pm-radius-control)); box-shadow: var(--pm-sf-line-raise); }`];

  override render() {
    return html`<div part="base" role="group" aria-label=${ifDefined(this.label)}>
      <slot @slotchange=${() => afterTask(this.#look)}></slot>
    </div>`;
  }

  /** The buttons marked now: one that leaves the row gets its own corners back. */
  #marked: Element[] = [];
  /** A button can be hidden later, by a style sheet too (for want of a permission, on a phone). The row is narrower then. */
  #sizes?: ResizeObserver;
  #watch() {
    const row = this.renderRoot.querySelector('[part="base"]');
    // In the next frame: the marks change the width again.
    this.#sizes ??= new ResizeObserver(() => requestAnimationFrame(() => together([this.#look])));
    if (row) this.#sizes.observe(row);
  }

  override connectedCallback() { super.connectedCallback(); if (this.hasUpdated) this.#watch(); }
  override disconnectedCallback() { super.disconnectedCallback(); this.#sizes?.disconnect(); }
  protected override firstUpdated() { this.#watch(); }

  #look: Look = () => {
    // What opens over the page (a menu, a hint) has no place in the row, nor has what is hidden.
    const items = this.renderRoot?.querySelector('slot')?.assignedElements().filter((el) => !el.matches('[popover], dialog') && el.checkVisibility?.() !== false) ?? [];
    const others = (el: Element) => el.parentElement !== this && el.parentElement instanceof PmButtonGroup;
    const places = new Map<Element, string | null>(this.#marked.filter((el) => !others(el)).map((el) => [el, null]));
    items.forEach((el, i) => places.set(el, items.length === 1 ? null : i === 0 ? 'first' : i === items.length - 1 ? 'last' : 'middle'));
    this.#marked = items;
    const moved = [...places].filter(([el, place]) => el.getAttribute('data-group') !== place);
    return moved.length ? () => moved.forEach(([el, place]) => { if (place) el.setAttribute('data-group', place); else el.removeAttribute('data-group'); }) : undefined;
  };
}

defineElement('pm-button-group', PmButtonGroup);

declare global {
  interface HTMLElementTagNameMap {
    'pm-button-group': PmButtonGroup;
  }
}
