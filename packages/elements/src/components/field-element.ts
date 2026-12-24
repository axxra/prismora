import type { PropertyDeclarations, PropertyValues } from 'lit';
import { PmElement } from '../base';
import type { FieldValidity } from '../field-validity';
import { countsNow } from '../counts-now';
import { drawFormDisabled } from '../form-disabled';
import { keptState } from '../kept-state';
import { type MessageKey, msg as translate } from '../messages';
import { pageLabel } from '../page-label';
import { askQuietly } from '../quiet-check';

export { toList } from '../value-list';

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
  #kept = keptState(this, this.internals);
  /** Set by the subclass: the controller that turns its value into validity, hint and error. */
  protected declare readonly field: FieldValidity;

  /** Disabled by the form: a disabled `<fieldset>` around the control. Not the author's `disabled`, and never written to it. */
  #formDisabled = false;

  constructor() { super(); this.readonly = false; }
  /** @ignore */
  formAssociatedCallback(form: HTMLFormElement | null) { askQuietly(form); }

  /** The page's own `<label>` elements for the field, as on a native one. */
  get labels(): NodeList { return this.internals.labels; }
  /**
   * What the field is called, and whether it shows that itself: its `label`, else what the page calls it (which stands in
   * the page), else the word it starts with.
   */
  protected named(label: string | undefined, start?: MessageKey): [name: string, shown: boolean] {
    if (label && (label !== start || this.hasAttribute('label'))) return [label, true];
    const page = pageLabel(this, this.blind);
    return page ? [page, false] : [start ? translate(this, start) : '', true];
  }

  /** The browser's word on whether the control is disabled now (its own attribute, or a fieldset around it): kept apart from `disabled`. */
  formDisabledCallback(disabled: boolean) { this.#formDisabled = disabled; drawFormDisabled(this); }
  /** Not usable now: `disabled`, or a disabled fieldset around it. What the control draws and checks before it acts. */
  protected get off(): boolean { return this.#formDisabled || (this as { disabled?: boolean | undefined }).disabled === true; }

  /**
   * The form hears of a value before the page does: the form value is written when the control draws and the
   * validity with it, so both are brought up to date before any event leaves. A listener that reads
   * `new FormData(form)` or asks `form.checkValidity()` then gets this value, not the one before.
   */
  protected override emit<K extends keyof E & string>(name: K, detail?: E[K], opts?: EventInit): boolean {
    if (this.field.error.event(name)) this.requestUpdate();
    this.settle();
    this.field.sync();
    return super.emit(name, detail, opts);
  }

  /**
   * After a form reset: the form value and the validity are the default's before `form.reset()` returns, so a
   * `new FormData(form)` or `requestSubmit()` right after it does not send the draft that was discarded.
   */
  protected resetDone(): void { this.field.reset(); this.settle(); this.field.sync(); }

  /** What a script sets counts at once: the form value and the validity are of this moment, and one draw follows. */
  override requestUpdate(...args: Parameters<PmElement['requestUpdate']>): void {
    super.requestUpdate(...args);
    const [set] = args;
    if (set === 'error' && this.field.error.set(!this.hasUpdated && this.hasAttribute('error'))) super.requestUpdate();
    if (!countsNow(this, set)) return;
    this.syncFormValue();
    this.field.sync();
  }
  protected override updated(changed: PropertyValues<this>): void { super.updated(changed); this.syncFormValue(); }
  /** Write what the form sends now. It is read before the draw too, when a script has set the value. */
  protected syncFormValue(): void {}

  /** Back or a reload: the browser gives back what it kept of the field. */
  formStateRestoreCallback(state: string, reason?: string): void {
    const text = this.#kept.read(state, reason);
    if (text === undefined) return;
    this.restore(text);
    // An error in the page is about the value that the page has.
    if (this.field.error.end()) this.requestUpdate();
  }
  /** Take the text that `setFormValue` gave the browser to keep. A control whose value is no text has nothing to take. */
  protected restore(_text: string): void {}
  /** What the form sends, and the text that stands for it in the tab's history. */
  protected setFormValue(value: string | FormData | null, text: string): void { this.#kept.write(value, text); }

  override focus(options?: FocusOptions) { if (!this.off) this.field.focus(options); }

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
