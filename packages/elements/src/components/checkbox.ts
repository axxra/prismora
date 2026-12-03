import { html, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { defineElement } from '../base';
import { PmFormControl } from './form-control';
import checkboxCss from '../styles/checkbox';

/**
 * Checkbox for turning an option on or off, with an optional mixed state.
 * @fires pm-change - When toggled. detail: { checked, value }
 * @tag pm-checkbox
 * @slot - Label text.
 * @example <pm-checkbox name="terms" required>I agree</pm-checkbox>
 */
export class PmCheckbox extends PmFormControl {
  static override styles = [...PmFormControl.styles, checkboxCss];
  static override componentName = 'checkbox';
  static override properties: PropertyDeclarations = {
    checked: { type: Boolean, reflect: true },
    indeterminate: { type: Boolean },
  };
  declare checked: boolean;
  declare indeterminate: boolean;
  protected kind: 'checkbox' | 'switch' = 'checkbox';
  #defaultChecked = false;

  constructor() {
    super();
    this.checked = false;
    this.indeterminate = false;
    this.value = 'on';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#defaultChecked = this.hasAttribute('checked');
    if (!this.getAttribute('value')) this.value = 'on';
  }

  override formResetCallback() {
    this.checked = this.#defaultChecked;
  }

  protected override syncFormValue() {
    this.internals.setFormValue(this.checked ? this.value : null);
  }

  override render() {
    const isSwitch = this.kind === 'switch';
    return html`<label class="pm-check-label" part="label">
        <input
          data-control
          part="control"
          type="checkbox"
          class=${isSwitch ? 'pm-switch' : 'pm-checkbox'}
          role=${isSwitch ? 'switch' : nothing}
          ?switch=${isSwitch}
          id=${this.controlId}
          .checked=${live(this.checked)}
          .indeterminate=${this.indeterminate}
          ?required=${this.required}
          ?disabled=${this.disabled}
          aria-invalid=${this.showInvalid ? 'true' : nothing}
          aria-describedby=${ifDefined(this.describedBy())}
          aria-readonly=${this.readonly ? 'true' : nothing}
          @click=${(e: Event) => { if (this.readonly) e.preventDefault(); }}
          @change=${(e: Event) => {
            this.checked = (e.target as HTMLInputElement).checked;
            this.indeterminate = false;
            this.emit('pm-change', { checked: this.checked, value: this.value });
          }}
        />
        <span><slot>${this.label}</slot></span>
      </label>
      ${this.hint ? html`<div class="pm-hint" id=${`${this.controlId}-hint`} part="hint">${this.hint}</div>` : nothing}`;
  }
}

defineElement('pm-checkbox', PmCheckbox);
