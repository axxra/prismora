import { language } from '../messages';
import { css, html, nothing, type PropertyDeclarations, type PropertyValues } from 'lit';
import { PmElement, type Size } from '../base';
import fieldCss from '../styles/field';
import { countsNow } from '../counts-now';
import { fieldError } from '../field-error';
import { drawFormDisabled } from '../form-disabled';
import { isSecret, keptState } from '../kept-state';
import { pageLabel } from '../page-label';
import { askQuietly, hearRefusal, quietly } from '../quiet-check';

export type NativeControl = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

/** What every form control fires. A control with more events, or more in a detail, extends this map and passes its own. */
export interface PmFormControlEvents {
  'pm-input': { value: string };
  'pm-change': { value: string };
}

/**
 * Form-associated base: label/hint/error wiring, validity mirroring, form reset/restore.
 * Label, hint and error render inside the same shadow root as the control so ARIA ids resolve.
 * @fires pm-input - On every value change while editing.
 * @fires pm-change - When the value is committed.
 */
export class PmFormControl<E extends PmFormControlEvents = PmFormControlEvents> extends PmElement<E> {
  static formAssociated = true;
  static override shadowRootOptions = { ...PmElement.shadowRootOptions, delegatesFocus: true };
  static override styles = [...PmElement.styles, fieldCss,
    css`
      :host { display: block; }
    `,
  ];

  static override properties: PropertyDeclarations = {
    name: { reflect: true },
    value: {},
    label: {},
    hint: {},
    error: {},
    size: { reflect: true },
    required: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    readonly: { type: Boolean, reflect: true },
    hideLabel: { type: Boolean, attribute: 'hide-label' },
  };

  /** Form field name: the value is submitted under it. */
  declare name?: string | undefined;
  /** Current value (submitted with the form). */
  declare value: string;
  /** Visible label (use `hide-label` to visually hide it). Without one the field is called what the page calls it: by `aria-labelledby` or `aria-label` on it, or by a `<label>` for it. */
  declare label?: string | undefined;
  /** Help text under the field, linked to it for screen readers. */
  declare hint?: string | undefined;
  /** Custom error message. It stops the form until the person changes the value. One that a script sets while the form is being filled in stops it until the script takes it back. */
  declare error?: string | undefined;
  /** Control size. */
  declare size?: Size | undefined;
  /** The form cannot be submitted until this has a value. */
  declare required: boolean;
  /** Not interactive and not submitted. */
  declare disabled: boolean;
  /** Focusable and submitted, but not editable. */
  declare readonly: boolean;
  /** Hide the label visually; it stays the accessible name. */
  declare hideLabel: boolean;

  protected internals = this.attachInternals();
  #kept = keptState(this, this.internals, () => this.secret);
  #error = fieldError(this, () => this.error);
  // One control per shadow root. A process counter would disconnect the hydrated label
  // from its field on the second server request, or whenever rendering order changed.
  protected controlId = 'ctl';
  #touched = false;
  /** Connected before: a control that is moved (a panel rebuilt, a field put in another column) keeps what it holds. */
  #connected = false;
  /** Disabled by the form: a disabled `<fieldset>` around the control. Not the author's `disabled`, and never written to it. */
  #formDisabled = false;

  constructor() {
    super();
    this.value = '';
    this.required = false;
    this.disabled = false;
    this.readonly = false;
    this.hideLabel = false;
    hearRefusal(this, this.#touch);
    // Half a date changes no value and fires no `input`: the form hears of it as the key comes up.
    this.addEventListener('keyup', () => this.#now());
  }
  /** @ignore */
  formAssociatedCallback(form: HTMLFormElement | null) { askQuietly(form); }

  override connectedCallback(): void {
    super.connectedCallback();
    // The first time only. Read again on a move, an emptied field looked new and was given its default back.
    if (this.#connected) return;
    this.#connected = true;
    // A 0 that a script has set is a value (an id, an amount).
    if (this.value == null || this.value === '') this.value = this.getAttribute('value') ?? '';
  }

  /** What a script sets counts at once: the form value and the validity are of this moment, and one draw follows. */
  override requestUpdate(...args: Parameters<PmElement['requestUpdate']>): void {
    super.requestUpdate(...args);
    const [set] = args;
    if (set === 'error' && this.#error.set(!this.hasUpdated && this.hasAttribute('error'))) super.requestUpdate();
    if (!countsNow(this, set)) return;
    this.syncFormValue();
    this.#check(set);
  }

  protected get control(): NativeControl | null {
    return this.renderRoot?.querySelector<NativeControl>('[data-control]') ?? null;
  }

  get form() { return this.internals.form; }
  /** The page's own `<label>` elements for the field, as on a native one. */
  get labels(): NodeList { return this.internals.labels; }
  /** What the field is called: its `label`, else what the page calls it. */
  protected get named(): string { return this.label || pageLabel(this, this.blind); }
  // Validity is worked out when the control draws. Whoever asks gets it for the value, `error` and `required` the
  // control has now, not for those of its last draw: a form helper that has just taken an error back asks at once.
  #now() { this.settle(); this.#check(); }
  get validity() { this.#now(); return this.internals.validity; }
  get validationMessage() { this.#now(); return this.internals.validationMessage; }
  checkValidity() { this.#now(); return quietly(() => this.internals.checkValidity()); }
  reportValidity() { this.#touch(); this.#now(); return this.internals.reportValidity(); }
  /** Check the value and show the error state now (as after leaving the field), without the browser's popup. */
  validate() { this.#touch(); return this.checkValidity(); }
  override focus(options?: FocusOptions) { this.control?.focus(options); }

  /**
   * Back to the default: the `value` attribute as it is now, as a native field's `defaultValue` is. The form value and
   * the validity are written before `form.reset()` returns, so a `new FormData(form)` or `requestSubmit()` right after
   * it sends the default, not the draft that was discarded.
   */
  formResetCallback() {
    this.#resets++;
    this.#touched = false;
    this.typedOver = undefined;
    this.#error.reset();
    this.requestUpdate();
    // A text that the browser cannot read as a value ("--5", half a date) counts as none, and the default can be none too.
    const c = this.control;
    if (c?.validity.badInput) c.value = '';
    this.toDefault();
    this.settle();
  }
  /** Put back the value that the page gave the field. */
  protected toDefault() { this.value = this.getAttribute('value') ?? ''; }
  /** Back or a reload: the browser gives back what it kept of the field. */
  formStateRestoreCallback(state: string, reason?: string) {
    const text = this.#kept.read(state, reason);
    if (text === undefined) return;
    this.restore(text);
    // An error in the page is about the value that the page has.
    this.#ended(this.#error.end());
  }
  /** Take the text that `setFormValue` gave the browser to keep. */
  protected restore(text: string) { this.value = text; }
  /**
   * Not for the browser to keep: a password, a one-time code, a field with `autocomplete="off"`. A browser keeps no
   * native field of these kinds either: after Back the next person at the computer would find it there.
   */
  protected get secret(): boolean { return isSecret(this); }
  /** What the form sends, and the text that stands for it in the tab's history. */
  protected setFormValue(value: string | FormData | null, text: string) { this.#kept.write(value, text); }
  /**
   * The browser's word on whether the control is disabled now: by its own attribute or by a fieldset around it.
   * It is kept apart from `disabled`. Copied there, a fieldset that was turned off would leave the control with a
   * `disabled` attribute of its own, and turning the fieldset on again would not bring it (or its value) back.
   */
  formDisabledCallback(disabled: boolean) { this.#formDisabled = disabled; drawFormDisabled(this); }
  /** Not usable now: `disabled`, or a disabled fieldset around it. What the control draws and checks before it acts. */
  protected get off(): boolean { return this.disabled || this.#formDisabled; }

  /**
   * The form hears of a value before the page does. The form value and the validity are written when the control
   * draws, which is after the event that announces the change: a listener that read `new FormData(form)` or asked
   * `form.checkValidity()` (an autosave, submit on change) got the value before this one. So the draw comes first.
   */
  protected override emit<K extends keyof E & string>(name: K, detail?: E[K], opts?: EventInit): boolean {
    if (name === 'pm-change') this.typedOver = undefined;
    this.#ended(this.#error.event(name));
    this.#now();
    return super.emit(name, detail, opts);
  }

  protected override updated(changed: PropertyValues<this>): void {
    super.updated(changed);
    // Compare against the live input, including edits that did not change the model.
    // Avoid resetting the insertion point and selection while the user types.
    if (this.#displayed !== undefined) {
      const control = this.control;
      if (control && control.value !== this.#displayed) control.value = this.#given = this.#displayed;
    }
    const shown = this.fieldMessage;
    this.syncFormValue();
    this.#check();
    // The message was rendered before the validity of this value was known: render again when that changed it,
    // so a message never lingers until the next (unrelated) update and moves the page then.
    if (shown !== this.fieldMessage) this.requestUpdate();
  }

  protected syncFormValue() {
    this.setFormValue(this.value, this.value);
  }

  /** Write the validity: the field's own check, and in its place the app's `error` while that holds. */
  #check(set?: PropertyKey) {
    this.syncValidity(set === 'error' ? undefined : set);
    const error = this.#error.stops();
    // A group whose options have not come yet has nothing to point at, and its error counts all the same.
    if (error) this.internals.setValidity({ customError: true }, error, this.control ?? undefined);
  }
  /** The app's error is over: what the field says of its new value is worked out before it is drawn. */
  #ended(over: boolean) { if (over) { this.#check(); this.requestUpdate(); } }

  /** The field's own check. `set` is the property a script has just set, when it is not of the last draw. */
  protected syncValidity(set?: PropertyKey) {
    const c = this.control;
    if (!c) return;
    // The browser checks the control inside. It is given a text here; anything else is drawn now, not after the step.
    if (set === 'value' && this.#displayed !== undefined) {
      // What it cannot read as a value ("12-") goes too, but not while a person is typing it: an app may write back what it hears.
      if (c.value !== this.value || (c.validity.badInput && !c.matches(':focus'))) { c.value = this.#given = this.value; this.requestUpdate(); }
    } else if (set) { this.settle(); return; }
    const { validity } = c;
    // Without a `min` a browser counts the steps of a field from the value it was given, so that one is always on them.
    const given = validity.stepMismatch && !validity.rangeOverflow && !c.getAttribute('min') && c.value === this.#given;
    if (validity.valid || given) this.internals.setValidity({});
    else {
      // Browsers can report an invalid state before they have a message (e.g. a control inside a hidden or
      // re-rendering subtree); setValidity throws on an empty message, so fall back to a generic one.
      const fallback = validity.valueMissing ? 'Please fill in this field.' : 'Please check this value.';
      const localized = validity.valueMissing && !validity.customError && language.read?.(this, fallback);
      this.internals.setValidity(validity, localized || c.validationMessage || fallback, c);
    }
  }

  /** What is said under the field: an `error` that holds, a problem of the value, an `error` the app has not taken back. */
  protected get fieldMessage(): string {
    return this.#error.shown(this.#touched && this.internals.validationMessage);
  }
  protected get showInvalid() { return Boolean(this.fieldMessage); }

  protected onInput(e: Event) {
    // A cast: the event is only typed by the template that a subclass writes, and a check would be in every field's bundle.
    const control = e.target as NativeControl;
    // A select and a range have no `readonly` of their own in HTML: the value people picked is put back.
    // Drawn again from the value: a range that is handed back an empty one would jump to its middle.
    if (this.readonly && control.value !== this.value) { control.value = this.value; this.requestUpdate(); return; }
    this.typedOver ??= this.value;
    this.value = control.value;
    this.emit('pm-input', { value: this.value });
  }

  /** Commit: show problems from now on and fire `pm-change` (with `detail`, or `{ value }`). */
  protected onChange(detail?: E['pm-change']) {
    if (this.readonly) return;
    this.#tried();
    this.emit('pm-change', detail ?? ({ value: this.value }));
  }

  /** The value before the person began to type, until a `pm-change` tells what became of it. */
  protected typedOver: string | undefined;
  /**
   * The typing is done: the browser's `change`, Enter before the form is sent, or the way out of the field, whichever
   * comes first. A letter that was typed and deleted again has changed nothing, as in a native field.
   */
  protected onDone = () => {
    if (this.typedOver !== undefined && this.typedOver !== this.value) { this.onChange(); return; }
    this.typedOver = undefined;
    this.#now();
  };
  /** The field is left. */
  protected onBlur() { this.onDone(); this.#tried(); }

  /** Problems show from now on. */
  #touch = () => { this.#touched = true; this.requestUpdate(); };
  /** Times the form was reset. */
  #resets = 0;
  /**
   * The person has tried the field. The message moves what is below it: while something else is being pressed it waits
   * for the release, or the click would miss the button it was aimed at. (The button may be the one that resets the form.)
   */
  #tried() {
    const resets = this.#resets;
    if (!document.querySelector(':active') || this.matches(':active')) { this.#touch(); return; }
    const released = () => setTimeout(() => { if (resets === this.#resets) this.#touch(); });
    // A finger is up already when a tap takes the focus: there the mouse that the browser acts out is released next.
    for (const type of ['pointerup', 'mouseup']) addEventListener(type, released, { once: true, capture: true });
  }

  #displayed: string | undefined;
  /** The last text in the control that nobody has typed: from the app, or the default after a reset. */
  #given = '';

  /** Field chrome and the text to synchronize after the control is mounted. */
  protected field(control: unknown, displayed?: string) {
    this.#displayed = displayed;
    const hintId = `${this.controlId}-hint`;
    const errId = `${this.controlId}-err`;
    const message = this.fieldMessage;
    const name = this.named;
    return html`<div class="pm-field" part="field">
      ${name
        ? html`<label for=${this.controlId} part="label" class=${this.hideLabel || !this.label ? 'pm-visually-hidden' : ''}
            >${name}</label
          >`
        : nothing}
      ${control}
      ${this.hint ? html`<span class="pm-hint" id=${hintId} part="hint">${this.hint}</span>` : nothing}
      <span class="pm-error" id=${errId} part="error" ?hidden=${!message} role=${message ? 'alert' : nothing}
        >${message}</span
      >
    </div>`;
  }

  protected describedBy() {
    const ids = [];
    if (this.hint) ids.push(`${this.controlId}-hint`);
    if (this.showInvalid) ids.push(`${this.controlId}-err`);
    return ids.length ? ids.join(' ') : undefined;
  }
}
