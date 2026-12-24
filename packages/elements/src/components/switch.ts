import { defineShadow as defineElement } from '../register';
import { PmCheckbox } from './checkbox';
import switchCss from '../styles/switch';

/**
 * On/off switch (form value like a checkbox).
 * @fires pm-change - When toggled.
 * @tag pm-switch
 * @example <pm-switch name="notifications" checked>Notifications</pm-switch>
 */
export class PmSwitch extends PmCheckbox {
  static override styles = [...PmCheckbox.styles, switchCss];
  static override componentName = 'switch';
  protected override kind = 'switch' as const;
}

defineElement('pm-switch', PmSwitch);

declare global {
  interface HTMLElementTagNameMap {
    'pm-switch': PmSwitch;
  }
}
