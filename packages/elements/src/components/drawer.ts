import { type PropertyDeclarations } from 'lit';
import { defineElement } from '../base';
import { deprecated } from '../deprecate';
import { PmDialog } from './dialog';
import { transitionSheet } from '../transition-sheet';
import drawerCss from '../styles/drawer';

/**
 * Side sheet / drawer (a modal dialog anchored to an edge). `side="bottom"` is a bottom sheet with a grab handle
 * that can be swiped down to close on touch screens.
 *
 * `size` sets the width of a start or end drawer: `sm` (20rem), `md` (24rem, the default, or `--pm-drawer-size`), `lg`
 * (32rem) or `full` (the screen); a top or bottom drawer is as wide as the screen, and `full` makes it as tall too.
 * With native mobile on (`mobile` here or on an ancestor, or `setMobile(true)`), a phone shows every drawer the way
 * `mobile-variant` says: a bottom sheet (`sheet`, the default), the whole screen (`fullscreen`) or a dialog in the
 * middle (`center`). `mobile="false"` keeps it at its side.
 * @tag pm-drawer
 * @cssprop --pm-drawer-size - Width of a start or end drawer without `size` (default 24rem).
 * @cssprop --pm-drawer-max-size - Tallest a top or bottom drawer grows (default 85dvh); below that it is as tall as its content.
 * @cssprop --pm-dialog-backdrop - Colour over the page behind it (default the theme's overlay; `transparent` keeps the page clear).
 * @cssprop --pm-dialog-backdrop-filter - Filter on the page behind it (default a small blur; `none` keeps it sharp).
 * @example <pm-drawer heading="Filters" side="end">…</pm-drawer>
 */
export class PmDrawer extends PmDialog {
  static override styles = [...PmDialog.styles, transitionSheet, drawerCss];
  static override componentName = 'drawer';
  static override properties: PropertyDeclarations = { side: { reflect: true }, placement: { attribute: false, noAccessor: true, state: true } };
  /** Edge the drawer slides in from: `start`, `end` (default), `top`, or `bottom` (a bottom sheet). */
  declare side: 'start' | 'end' | 'top' | 'bottom';
  constructor() {
    super();
    this.side = 'end';
    this.dismiss = 'any';
  }
  /**
   * The edge it slides in from.
   * @deprecated Use `side`, the name of its attribute.
   */
  get placement(): 'start' | 'end' | 'top' | 'bottom' { return this.side; }
  set placement(value: 'start' | 'end' | 'top' | 'bottom') {
    deprecated('pm-drawer `placement`', '0.3.0', '`side`');
    this.side = value;
  }
  /** What `mobile-variant` makes of it on a phone in native mode; nothing elsewhere. */
  get #phone() { return this._compact ? this.mobileVariant ?? 'sheet' : undefined; }
  protected override get sheet() { return this.side === 'bottom' || this.#phone === 'sheet'; }
  protected override get edge() { return this.#phone === 'sheet' ? 'bottom' : this.side === 'end' ? undefined : this.side; }
  protected override get roleTransition() {
    if (this.sheet) return 'slide-up' as const;
    if (this.#phone === 'center') return 'scale' as const;
    return this.side === 'start' ? 'slide-start' as const : this.side === 'top' ? 'slide-down' as const : 'slide-end' as const;
  }
  /** `mobile-variant="center"` on a phone draws it as a dialog. */
  protected override get cls() { return this.#phone === 'center' ? 'pm-dialog' : 'pm-drawer'; }
}

defineElement('pm-drawer', PmDrawer);

declare global {
  interface HTMLElementTagNameMap {
    'pm-drawer': PmDrawer;
  }
}
