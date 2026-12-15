import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { PmElement, defineElement } from '../base';
import badgeCss from '../styles/badge';

/**
 * Small label for status, counts or categories.
 * @tag pm-badge
 * @example <pm-badge tone="success" dot>Active</pm-badge>
 */
export class PmBadge extends PmElement {
  static override componentName = 'badge';
  static override themed = ['variant'];
  static override styles = [...PmElement.styles, badgeCss, css`:host { display: inline-flex; vertical-align: middle; }`];
  static override properties: PropertyDeclarations = { variant: { reflect: true }, size: { reflect: true }, dot: { type: Boolean } };
  declare variant?: 'soft' | 'solid' | 'outline' | undefined;
  declare size?: 'md' | 'lg' | undefined;
  /** Show a small status dot before the text. */
  declare dot?: boolean | undefined;
  override render() {
    return html`<span part="base" class="pm-badge" data-variant=${ifDefined(this.themedValue('variant'))} data-size=${ifDefined(this.size)}>
      ${this.dot ? html`<span class="pm-badge-dot" aria-hidden="true"></span>` : nothing}<slot></slot>
    </span>`;
  }
}

defineElement('pm-badge', PmBadge);

declare global {
  interface HTMLElementTagNameMap {
    'pm-badge': PmBadge;
  }
}
