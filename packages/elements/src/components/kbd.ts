import { css, html, nothing, type PropertyDeclarations } from 'lit';
import { PmElement } from '../base';
import { defineShadow as defineElement } from '../register';
import kbdCss from '../styles/kbd';

/**
 * Keyboard key or shortcut.
 * @tag pm-kbd
 * @slot - Key label, e.g. ⌘ or Ctrl.
 * @example <pm-kbd>⌘</pm-kbd> <pm-kbd>K</pm-kbd>
 */
export class PmKbd extends PmElement {
  static override componentName = 'kbd';
  // The host is a piece of left-to-right text around its key, so that the keys of a shortcut beside each other, and the
  // spaces between them, are one such piece in a line that runs right to left. It has no line height of its own.
  static override styles = [...PmElement.styles, kbdCss, css`:host { display: inline; direction: ltr; unicode-bidi: embed; line-height: 0; } .pm-kbd { vertical-align: middle; }`];
  static override properties: PropertyDeclarations = { size: { reflect: true } };
  declare size?: 'sm' | 'md' | 'lg' | undefined;
  override render() {
    return html`<kbd class="pm-kbd" part="base" data-size=${this.size ?? nothing}><slot></slot></kbd>`;
  }
}

defineElement('pm-kbd', PmKbd);

declare global {
  interface HTMLElementTagNameMap {
    'pm-kbd': PmKbd;
  }
}
