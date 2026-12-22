import { html, isServer, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { defineElement } from '../base';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import checkboxCss from '../styles/checkbox';

/** `pm-input` is `never`: the value changes when a choice is made, which is `pm-change`. */
export interface PmCheckboxEvents extends PmFormControlEvents { 'pm-input': never; 'pm-change': { checked: boolean; value: string } }

/**
 * Checkbox for turning an option on or off, with an optional mixed state.
 * @fires pm-change - When toggled.
 * @tag pm-checkbox
 * @slot - Label text.
 * @example <pm-checkbox name="terms" required>I agree</pm-checkbox>
 */
export class PmCheckbox extends PmFormControl<PmCheckboxEvents> {
  static override styles = [...PmFormControl.styles, checkboxCss];
  static override componentName = 'checkbox';
  static override properties: PropertyDeclarations = {
    checked: { type: Boolean, reflect: true },
    indeterminate: { type: Boolean },
  };
  declare checked: boolean;
  declare indeterminate: boolean;
  protected kind: 'checkbox' | 'switch' = 'checkbox';
  /** Read when the box is first connected: `checked` is reflected, so later the attribute is its state, not its default. */
  #defaultChecked?: boolean | undefined;

  constructor() {
    super();
    this.checked = false;
    this.indeterminate = false;
    this.value = 'on';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#defaultChecked ??= this.hasAttribute('checked');
  }

  override formResetCallback() {
    this.checked = this.#defaultChecked ?? false;
    this.settle();
  }

  override formStateRestoreCallback(state: string) {
    this.checked = state === this.value;
    this.indeterminate = false;
    this.settle();
  }

  protected override syncFormValue() {
    this.internals.setFormValue(this.checked ? this.value : null);
  }

  override render() {
    const message = this.error || (this.showInvalid ? this.internals.validationMessage : '');
    const isSwitch = this.kind === 'switch';
    return html`<label class="pm-check-label" part="label" data-size=${ifDefined(this.size)}>
        <input
          data-control
          part="control"
          type="checkbox"
          class=${isSwitch ? 'pm-switch' : 'pm-checkbox'}
          role=${isSwitch ? 'switch' : nothing}
          ?switch=${isSwitch}
          id=${this.controlId}
          .checked=${isServer && !this.checked ? nothing : live(this.checked)}
          .indeterminate=${this.indeterminate}
          ?required=${this.required}
          ?disabled=${this.off}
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
        <span class=${this.hideLabel ? 'pm-visually-hidden' : nothing}><slot>${this.label}</slot></span>
      </label>
      ${this.hint ? html`<div class="pm-hint" id=${`${this.controlId}-hint`} part="hint">${this.hint}</div>` : nothing}
      <span class="pm-error" id=${`${this.controlId}-err`} part="error" ?hidden=${!message} role=${message ? 'alert' : nothing}>${message}</span>`;
  }
}

defineElement('pm-checkbox', PmCheckbox);

declare global {
  interface HTMLElementTagNameMap {
    'pm-checkbox': PmCheckbox;
  }
}
