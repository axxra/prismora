import { type PropertyDeclarations, type PropertyValues } from 'lit';
import { defineElement } from '../base';
import { PmDialog } from './dialog';
import drawerCss from '../styles/drawer';

/**
 * Side sheet / drawer (a modal dialog anchored to an edge). `side="bottom"` is a bottom sheet with a grab handle
 * that can be swiped down to close on touch screens.
 * @tag pm-drawer
 * @example <pm-drawer heading="Filters" side="end">…</pm-drawer>
 */
export class PmDrawer extends PmDialog {
  static override styles = [...PmDialog.styles, drawerCss];
  static override componentName = 'drawer';
  static override properties: PropertyDeclarations = { placement: { reflect: true, attribute: 'side' } };
  /** Edge the drawer slides in from: start, end (default) or bottom (a bottom sheet). */
  declare placement: 'start' | 'end' | 'bottom' | 'top';
  protected override cls = 'pm-drawer';
  constructor() {
    super();
    this.placement = 'end';
    this.dismiss = 'any';
  }
  protected override get sheet() { return this.placement === 'bottom'; }
  override willUpdate(changed: PropertyValues<this>) {
    super.willUpdate(changed);
    this.side = this.placement === 'end' ? undefined : this.placement;
  }
}

defineElement('pm-drawer', PmDrawer);

declare global {
  interface HTMLElementTagNameMap {
    'pm-drawer': PmDrawer;
  }
}
