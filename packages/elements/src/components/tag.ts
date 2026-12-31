import { msg as translate } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, defineElement } from '../base';
import tagCss from '../styles/tag';
import { lineIcon, namedIcon } from '../named-icon';
import { CLOSE } from '../shapes';

export interface PmTagEvents {
  'pm-remove': { value: string };
  'pm-change': { selected: boolean; value: string };
}

/**
 * Tag / chip. Static label, removable token, or toggleable filter chip (`selectable`).
 * @tag pm-tag
 * @slot - Label.
 * @slot start - Leading icon or avatar.
 * @fires pm-remove - Remove button pressed (call `event.preventDefault()` to keep the tag).
 * @fires pm-change - Filter chip toggled.
 * @csspart base - The tag.
 * @csspart remove - The button that removes it.
 * @example <pm-tag tone="success" removable>Design</pm-tag>
 */
export class PmTag extends PmElement<PmTagEvents> {
  static override componentName = 'tag';
  static override themed = ['variant'];
  static override styles = [...PmElement.styles, tagCss, css`:host { display: inline-flex; vertical-align: middle; max-inline-size: 100%; }`];
  static override properties: PropertyDeclarations = { iconStart: { attribute: 'icon-start', reflect: true },
    variant: { reflect: true },
    size: { reflect: true },
    removable: { type: Boolean, reflect: true },
    selectable: { type: Boolean, reflect: true },
    selected: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    value: {},
  };
  /** Registered icon name shown before the content (see `registerIcons`); a `start` slot overrides it. */
  declare iconStart?: string | undefined;
  declare variant?: 'soft' | 'solid' | 'outline' | undefined;
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  /** Shows a remove button; removes the tag unless `pm-remove` is cancelled. */
  declare removable: boolean;
  /** Toggleable filter chip (button with aria-pressed). */
  declare selectable: boolean;
  declare selected: boolean;
  declare disabled: boolean;
  /** Value reported in events (defaults to the text). */
  declare value?: string | undefined;

  constructor() {
    super();
    this.removable = false;
    this.selectable = false;
    this.selected = false;
    this.disabled = false;
  }

  get #value() { return this.value ?? this.textContent?.trim() ?? ''; }

  /** The remove button names the tag: its name follows the text, also where an app writes into the text node it has. */
  #text?: MutationObserver | undefined;
  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    if (!this.removable || this.#text) return;
    this.#text = new MutationObserver(() => this.requestUpdate());
    this.#text.observe(this, { childList: true, subtree: true, characterData: true });
  }

  override render() {
    const variant = this.themedValue('variant');
    const inner = html`<slot name="start">${namedIcon(this.iconStart)}</slot><span class="pm-tag-label"><slot></slot></span>`;
    if (this.selectable) {
      return html`<button type="button" class="pm-tag" part="base" data-variant=${variant ?? nothing} data-size=${this.size ?? nothing}
        aria-pressed=${this.selected ? 'true' : 'false'} ?disabled=${this.disabled} @click=${this.#toggle}>${inner}</button>`;
    }
    return html`<span class="pm-tag" part="base" data-variant=${variant ?? nothing} data-size=${this.size ?? nothing}>
      ${inner}
      ${this.removable
        ? html`<button type="button" class="pm-tag-remove" part="remove" aria-label=${translate(this, 'Remove {label}', { label: this.#value })} ?disabled=${this.disabled} @click=${this.#remove}>${lineIcon(CLOSE)}</button>`
        : nothing}
    </span>`;
  }

  #toggle() {
    this.selected = !this.selected;
    this.emit('pm-change', { selected: this.selected, value: this.#value });
  }

  #remove() {
    if (this.emit('pm-remove', { value: this.#value }, { cancelable: true })) this.remove();
  }
}

defineElement('pm-tag', PmTag);

declare global {
  interface HTMLElementTagNameMap {
    'pm-tag': PmTag;
  }
}
