import { type PropertyDeclarations } from 'lit';
import { defineElement } from '../base';
import { deprecated } from '../deprecate';
import { PmDialog } from './dialog';
import drawerCss from '../styles/drawer';

/**
 * Side sheet / drawer (a modal dialog anchored to an edge). `side="bottom"` is a bottom sheet with a grab handle
 * that can be swiped down to close on touch screens.
 * @tag pm-drawer
 * @cssprop --pm-drawer-max-size - Tallest a top or bottom drawer grows (default 85dvh); below that it is as tall as its content.
 * @cssprop --pm-dialog-backdrop - Colour over the page behind it (default the theme's overlay; `transparent` keeps the page clear).
 * @cssprop --pm-dialog-backdrop-filter - Filter on the page behind it (default a small blur; `none` keeps it sharp).
 * @example <pm-drawer heading="Filters" side="end">…</pm-drawer>
 */
export class PmDrawer extends PmDialog {
  static override styles = [...PmDialog.styles, drawerCss];
  static override componentName = 'drawer';
  static override properties: PropertyDeclarations = { side: { reflect: true } };
  /** Edge the drawer slides in from: `start`, `end` (default), `top`, or `bottom` (a bottom sheet). */
  declare side: 'start' | 'end' | 'top' | 'bottom';
  protected override cls = 'pm-drawer';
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
  protected override get sheet() { return this.side === 'bottom'; }
  protected override get edge() { return this.side === 'end' ? undefined : this.side; }
}

defineElement('pm-drawer', PmDrawer);

declare global {
  interface HTMLElementTagNameMap {
    'pm-drawer': PmDrawer;
  }
}
