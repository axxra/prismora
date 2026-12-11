import type { PropertyDeclarations } from 'lit';
import { PmElement } from '../base';
import type { FieldValidity } from '../field-validity';
import { drawFormDisabled } from '../form-disabled';

/** A list of values from an array, a JSON array (`'["a","b"]'`) or comma-separated text. */
export function toList(v: unknown): string[] {
  if (Array.isArray(v)) return v.map(String);
  const text = typeof v === 'string' ? v.trim() : '';
  if (text.startsWith('[')) {
    try { const list: unknown = JSON.parse(text); if (Array.isArray(list)) return list.map(String); } catch { /* not JSON: commas */ }
  }
  return text.split(',').map((x) => x.trim()).filter(Boolean);
}

/**
 * Form-associated base for controls that draw their own field (rating, segmented, toggle group, range slider,
 * cascader, tree select, transfer, signature, file upload). It gives them the validation API of `PmFormControl`
 * (`form`, `validity`, `validationMessage`, `willValidate`, `checkValidity()`, `reportValidity()`, `validate()`),
 * so `pm-form` and native forms check them like any input, and `readonly`. The subclass creates the
 * `FieldValidity` controller that sets the validity.
 */
export class PmFieldElement<E extends object = Record<never, never>> extends PmElement<E> {
  static formAssociated = true;
  static override properties: PropertyDeclarations = {
    readonly: { type: Boolean, reflect: true },
  };

  /** Focusable and submitted, but the user cannot change the value. */
  declare readonly: boolean;

  protected readonly internals: ElementInternals = this.attachInternals();
  /** Set by the subclass: the controller that turns its value into validity, hint and error. */
  protected declare readonly field: FieldValidity;

  /** Disabled by the form: a disabled `<fieldset>` around the control. Not the author's `disabled`, and never written to it. */
  #formDisabled = false;

  constructor() { super(); this.readonly = false; }

  /** The browser's word on whether the control is disabled now (its own attribute, or a fieldset around it): kept apart from `disabled`. */
  formDisabledCallback(disabled: boolean) { this.#formDisabled = disabled; drawFormDisabled(this); }
  /** Not usable now: `disabled`, or a disabled fieldset around it. What the control draws and checks before it acts. */
  protected get off(): boolean { return this.#formDisabled || (this as { disabled?: boolean }).disabled === true; }

  /**
   * The form hears of a value before the page does: the form value is written when the control draws and the
   * validity with it, so both are brought up to date before any event leaves. A listener that reads
   * `new FormData(form)` or asks `form.checkValidity()` then gets this value, not the one before.
   */
  protected override emit<K extends keyof E & string>(name: K, detail?: E[K], opts?: EventInit): boolean {
    this.settle();
    this.field.sync();
    return super.emit(name, detail, opts);
  }

  /** The form this control belongs to. */
  get form(): HTMLFormElement | null { return this.internals.form; }
  /** Validity of the current value (`valueMissing` when required and empty, `customError` with `error`). */
  get validity(): ValidityState { this.field.sync(); return this.internals.validity; }
  /** The message the browser would show for the current problem (empty when valid). */
  get validationMessage(): string { this.field.sync(); return this.internals.validationMessage; }
  /** False when the control is not checked on submit (disabled, or outside a form that validates). */
  get willValidate(): boolean { return this.internals.willValidate; }
  /** True when the value is valid. Does not show a message. */
  checkValidity(): boolean { return this.field.check(); }
  /** Check the value, show the error state and let the browser report the problem. */
  reportValidity(): boolean { return this.field.report(); }
  /** Check the value and show the error state now (as after an interaction), without the browser's popup. */
  validate(): boolean { return this.field.validate(); }
}
