import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import { msg as translate } from '../messages';
import avatarCss from '../styles/avatar';

/**
 * Overlapping avatars with an overflow count.
 * @tag pm-avatar-group
 * @slot - `pm-avatar` elements.
 * @csspart overflow - The "+3" at the end, for those that are not shown (with `max`).
 * @example <pm-avatar-group max="3"><pm-avatar name="Ada Lovelace"></pm-avatar><pm-avatar name="Alan Turing"></pm-avatar><pm-avatar name="Grace Hopper"></pm-avatar><pm-avatar name="Linus Torvalds"></pm-avatar></pm-avatar-group>
 */
export class PmAvatarGroup extends PmElement {
  static override componentName = 'avatar-group';
  // On neumorphic the stack rises as one piece; each avatar keeps only its ring, so none shades the next. A filter, as in
  // the class: the shadow follows the circles.
  // The overlap follows the size, and initials stand in the middle of what the next avatar leaves of theirs, so it never
  // covers them. Every avatar goes back by it, the
  // first of a row too: the start has room for it.
  static override styles = [...PmElement.styles, avatarCss, css`
    :host { display: inline-flex; max-inline-size: 100%; vertical-align: middle; }
    [part='base'] { display: inline-flex; flex-wrap: wrap; row-gap: var(--pm-space-1); padding-inline-start: var(--_overlap); align-items: center; filter: var(--pm-sf-mark-filter); }
    ::slotted(*) { box-shadow: 0 0 0 var(--pm-border-width-strong) var(--pm-sf-opaque); border-radius: 50%; corner-shape: round; --pm-sf-line-raise: 0 0 0 transparent; }
    :host { --_overlap: 0.5rem; }
    :host([size='xs']) { --_overlap: 0.25rem; }
    :host([size='sm']) { --_overlap: 0.375rem; }
    :host([size='lg']) { --_overlap: 0.625rem; }
    :host([size='xl']) { --_overlap: 0.875rem; }
    ::slotted(*), .pm-avatar { margin-inline-start: calc(var(--_overlap) * -1); }
    ::slotted(:not(:last-child)) { --_under: calc(var(--_overlap) + var(--pm-border-width-strong)); }
    .pm-avatar { box-shadow: 0 0 0 var(--pm-border-width-strong) var(--pm-sf-opaque); font-size: 0.8em; }
  `];
  static override properties: PropertyDeclarations = { max: { type: Number }, size: { reflect: true }, label: {}, _extra: { state: true } };
  /** Show at most this many avatars, then "+N". */
  declare max?: number | undefined;
  declare size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl' | undefined;
  /** Accessible group name, e.g. "Project members". */
  declare label?: string | undefined;
  declare _extra: number;
  constructor() { super(); this._extra = 0; }

  override render() {
    return html`<div part="base" role="group" aria-label=${this.label ?? nothing}>
      <slot @slotchange=${this.#layout}></slot>
      ${this._extra > 0
        ? html`<span class="pm-avatar" data-size=${this.size ?? nothing} part="overflow" role="img" aria-label=${translate(this, '{n} more', { n: this._extra })}>+${this._extra}</span>`
        : nothing}
    </div>`;
  }

  protected override willUpdate(changed: PropertyValues<this>) { super.willUpdate(changed); this.#layout(); }

  /** The avatars whose size the group set. */
  #sized = new WeakSet<Element>();

  #layout() {
    const items = [...this.children];
    const max = this.max && this.max > 0 ? this.max : items.length;
    items.forEach((el, i) => {
      el.toggleAttribute('hidden', i >= max);
      // The group's size goes to the avatars that have none of their own, and leaves with it.
      if (!this.#sized.has(el) && el.hasAttribute('size')) return;
      if (this.size) { el.setAttribute('size', this.size); this.#sized.add(el); }
      else if (this.#sized.delete(el)) el.removeAttribute('size');
    });
    const extra = Math.max(0, items.length - max);
    if (extra !== this._extra) this._extra = extra;
  }
}

defineElement('pm-avatar-group', PmAvatarGroup);

declare global {
  interface HTMLElementTagNameMap {
    'pm-avatar-group': PmAvatarGroup;
  }
}
