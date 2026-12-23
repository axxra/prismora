/**
 * Hint, error message and required validation for form-associated elements that build their own field markup
 * (the `PmFieldElement` controls: rating, segmented, toggle group, range slider, file upload, transfer, …). Matches `FormControl`: the same `pm-hint` /
 * `pm-error` markup and ids for `aria-describedby`, the app's `error` (field-error.ts), and a required/invalid
 * message that appears only after the user has tried to submit (the form's `invalid` event) or interacted.
 */
import { html, nothing, type ReactiveController, type ReactiveControllerHost } from 'lit';
import { type FieldError, fieldError } from './field-error';

export interface FieldValidityOptions {
  hint: () => string | undefined;
  /** The app's `error`. How long it counts: field-error.ts. */
  error: () => string | undefined;
  /** Required but empty. */
  missing: () => boolean;
  /** Message for `missing` (shown and reported to the form). */
  missingMessage: string | (() => string);
  /** Focus target the browser uses when reporting the error. */
  anchor: () => HTMLElement | null | undefined;
}

export class FieldValidity implements ReactiveController {
  readonly id = 'fld';
  readonly hintId = `${this.id}-hint`;
  readonly errorId = `${this.id}-err`;
  /** The app's `error`, and whether it is still about the value the field holds. */
  readonly error: FieldError;
  #touched = false;
  /** A quiet `checkValidity()` is running: its `invalid` event does not reveal the message. */
  #quiet = false;

  constructor(
    private readonly host: ReactiveControllerHost & HTMLElement & { readonly form: HTMLFormElement | null },
    private readonly internals: ElementInternals,
    private readonly opts: FieldValidityOptions,
  ) {
    this.error = fieldError(host, opts.error);
    host.addController(this);
  }

  hostConnected() { this.host.addEventListener('invalid', this.#onInvalid); }
  hostDisconnected() { this.host.removeEventListener('invalid', this.#onInvalid); }
  hostUpdated() { this.sync(); }

  /** Write the current problem (or none) to the element's validity now. */
  sync() {
    const error = this.error.holds();
    const msg = error || this.#problem();
    const anchor = this.opts.anchor() ?? undefined;
    if (!msg) this.internals.setValidity({});
    else this.internals.setValidity(error ? { customError: true } : { valueMissing: true }, msg, anchor);
  }

  #onInvalid = () => { if (!this.#quiet) this.touch(); };
  #problem() {
    if (!this.opts.missing()) return '';
    const message = this.opts.missingMessage;
    return typeof message === 'string' ? message : message();
  }

  /** The user has interacted: show problems from now on. */
  touch() { if (!this.#touched) { this.#touched = true; this.host.requestUpdate(); } }
  /** `checkValidity()`: the validity of the current value, without showing a message. */
  check(): boolean {
    this.sync();
    this.#quiet = true;
    try { return this.internals.checkValidity(); } finally { this.#quiet = false; }
  }
  /** `validate()`: check and show the message now (as after an interaction), without the browser's popup. */
  validate(): boolean { this.sync(); this.touch(); return this.internals.checkValidity(); }
  /** `reportValidity()`: check, show the message and let the browser report it. */
  report(): boolean { this.sync(); this.touch(); return this.internals.reportValidity(); }
  /** Form reset: hide problems again until the next submit or interaction. */
  reset() { this.#touched = false; this.error.reset(); this.host.requestUpdate(); }

  /** Message currently shown: the app's `error`, or `missing` after a submit or an interaction. */
  get message(): string { return this.error.holds() || (this.#touched && this.#problem()) || this.error.said(); }
  get invalid(): boolean { return !!this.message; }
  /** The same focus target as native validation uses. */
  focus(options?: FocusOptions) { this.opts.anchor()?.focus(options); }
  /** Ids for `aria-describedby` on the focusable control(s). */
  get describedBy(): string | undefined {
    const ids = [this.opts.hint() ? this.hintId : '', this.message ? this.errorId : ''].filter(Boolean);
    return ids.length ? ids.join(' ') : undefined;
  }
  /** Hint and error lines to render under the control. */
  messages() {
    const hint = this.opts.hint();
    const msg = this.message;
    return html`${hint ? html`<span class="pm-hint" id=${this.hintId} part="hint">${hint}</span>` : nothing}<span class="pm-error"
      id=${this.errorId} part="error" ?hidden=${!msg} role=${msg ? 'alert' : nothing}>${msg}</span>`;
  }
}
