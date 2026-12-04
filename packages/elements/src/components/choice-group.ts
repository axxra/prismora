import { html, nothing } from 'lit';
import { PmFormControl, type PmFormControlEvents } from './form-control';

/**
 * A form control that is a group of choices (checkbox group, radio group). It lives in its own module so that a
 * page with one input or one switch does not carry the group's markup.
 */
export class PmChoiceGroup<E extends PmFormControlEvents = PmFormControlEvents> extends PmFormControl<E> {
  /** The chrome of the group: a fieldset whose legend is the label, then the hint and the problem. */
  protected group(choices: unknown, layout: string) {
    const message = this.error || (this.showInvalid ? this.internals.validationMessage : '');
    return html`<fieldset class="pm-field" part="field" ?data-readonly=${this.readonly} aria-describedby=${this.describedBy() ?? nothing}>
      ${this.label ? html`<legend class=${this.hideLabel ? 'pm-visually-hidden' : 'pm-label'} part="label" ?data-required=${this.required}>${this.label}</legend>` : nothing}
      <div class=${layout} style="--pm-gap:var(--pm-space-2)">${choices}</div>
      ${this.hint ? html`<span class="pm-hint" id=${`${this.controlId}-hint`} part="hint">${this.hint}</span>` : nothing}
      <span class="pm-error" id=${`${this.controlId}-err`} part="error" ?hidden=${!message} role=${message ? 'alert' : nothing}>${message}</span>
    </fieldset>`;
  }
}
