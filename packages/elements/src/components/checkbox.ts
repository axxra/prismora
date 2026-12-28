import type { On } from '../listener';
import { css, html, isServer, nothing, type PropertyDeclarations } from 'lit';
import { ifDefined } from 'lit/directives/if-defined.js';
import { live } from 'lit/directives/live.js';
import { defineShadow as defineElement } from '../register';
import { PmFormControl, type PmFormControlEvents } from './form-control';
import { pressInside } from '../page-label';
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
  // At least a line of the page high, with the label in the middle of it: on a line of text of its own, a box would stand
  // lower and a switch higher than what is beside it.
  static override styles = [...PmFormControl.styles, checkboxCss, css`:host { display: grid; grid-template-rows: minmax(1lh, auto); align-content: start; } .pm-check-label { place-self: center start; }`];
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
    pressInside(this, () => this.control?.click());
    this.checked = false;
    this.indeterminate = false;
    this.value = 'on';
  }

  override connectedCallback(): void {
    super.connectedCallback();
    this.#defaultChecked ??= this.hasAttribute('checked');
  }

  protected override toDefault() { this.checked = this.#defaultChecked ?? false; }

  protected override restore(text: string) {
    this.indeterminate = false;
    this.checked = text !== 'off';
    this.settle();
  }

  // An unchecked box sends nothing, and that is to be kept too: a box that is on by default would be on again after Back.
  protected override syncFormValue() {
    this.setFormValue(this.checked ? this.value : null, this.checked ? 'on' : 'off');
  }

  override render() {
    const message = this.fieldMessage;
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
          aria-label=${(this.label || this.textContent?.trim() ? this.getAttribute('aria-label') : this.named) || nothing}
          aria-invalid=${this.showInvalid ? 'true' : nothing}
          aria-describedby=${ifDefined(this.describedBy())}
          aria-readonly=${this.readonly ? 'true' : nothing}
          @click=${(e: Event) => { if (this.readonly) e.preventDefault(); }}
          @change=${(e: On<HTMLInputElement>) => {
            this.indeterminate = false;
            this.checked = e.currentTarget.checked;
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
