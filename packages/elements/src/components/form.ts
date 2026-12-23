import { watchLanguage } from '../watch-ancestors';
import { msg as translate } from '../messages';
import { SafeHTMLElement, defineElement } from '../light-element';
import helpersCss from '../styles/helpers';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { submitButtons, type SubmitButton } from '../submit-button';
import { tunable } from '../tuned';

type Field = HTMLElement & { name?: string | undefined; label?: string; error?: string | undefined; value?: unknown; validate?: (() => boolean) | undefined; checkValidity(): boolean; validity?: ValidityState | undefined; validationMessage?: string | undefined; willValidate?: boolean | undefined; loading?: boolean; disabled?: boolean | undefined };
export interface FormSubmitDetail {
  form: HTMLFormElement;
  /** What the form sends, with the entry of the submit button that was pressed when it has a `name`. */
  data: FormData;
  /** Field values by name; a name used more than once becomes an array. */
  values: Record<string, FormDataEntryValue | FormDataEntryValue[]>;
  /**
   * Keep the form busy until the promise settles. Resolve or reject with `{ errors: { field: 'message' } }` to show
   * server errors: each goes on its field only while the field still holds what was sent (not after an edit, a reset,
   * or another record in the form).
   */
  waitUntil(promise: Promise<unknown>): void;
}

export interface PmFormEvents {
  'pm-submit': FormSubmitDetail;
  'pm-invalid': { fields: { name: string; label: string; message: string }[] };
}

/**
 * Form helper around a native `<form>`: validation summary, busy submit button and server errors.
 *
 * On submit it validates every field and lists the problems in an error summary that takes focus (each entry jumps
 * to its field). It keeps the submit button busy while the request runs, and shows errors returned by the server on
 * the right fields.
 *
 * Listen for `pm-submit`; call `event.detail.waitUntil(promise)` for async work. A form without an `action` never
 * reloads the page. The button that was pressed counts as in a native form: its `name` and `value` are in
 * `detail.data` and `detail.values`, and a button with `formnovalidate` ("Save draft") submits without the check.
 *
 * The `<form>` inside can be replaced while the helper stays (another record, a framework's `key`): the new form is
 * the one that is checked and saved from then on, and a save of the old one that is still running is dropped.
 *
 * An answer is about what was sent. An error that comes back for a field edited since is dropped (the new value was
 * never checked), and so are all of them after a reset or when the form is given another record (its `action`
 * changes, as on a client navigation from `/orders/1` to `/orders/2`). The busy state ends either way. The `error` of a
 * field goes by the same rule, also without the helper: it stops the form until its value is changed.
 * @tag pm-form
 * @slot - One `<form>` with Prismora or native controls.
 * @attr {boolean} no-summary - Do not show the error summary; focus the first invalid field instead.
 * @attr {string} summary-title - Heading of the error summary (default "Please fix 2 fields", with the number of fields that have a problem).
 * @fires pm-submit - The form is valid and was submitted.
 * @fires pm-invalid - Submit was blocked. `detail.fields` lists the fields with a problem.
 * @example <pm-form><form><pm-input label="Email" name="email" type="email" required></pm-input><pm-button type="submit">Subscribe</pm-button></form></pm-form>
 */
export class PmForm extends SafeHTMLElement<PmFormEvents> {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmFormEvents;
  /** The form the helper has set up: the first `<form>` inside, as of the last look. */
  #form: HTMLFormElement | null = null;
  #busy = false;
  /** The server errors that are showing, by field: what the form sent for it, and the way to take the error off that field again. */
  #server = new Map<Field, { sent: FormDataEntryValue[]; undo(): void }>();
  /** The save that is running. A save of a form that has since been replaced is not this one, and its answer is dropped. */
  #save: object | null = null;
  /** The submit buttons the helper is holding while a save runs, to hand back as they were. */
  #held = new Set<SubmitButton>();
  /** Records the app writing `disabled` on a held native button: from then on the button is the app's. */
  #touched?: MutationObserver | undefined;
  /** Sees the form being replaced (a record switch, a framework's `key`) before the next click on Save. */
  #swap?: MutationObserver | undefined;
  /** Resets so far: an answer to a save made before the last one is about a draft that was thrown away. */
  #resets = 0;

  /**
   * The native `<form>` inside, as it is now. An app can replace it (another record, a framework's `key`): the new
   * one is taken over, and what belonged to the old one (its summary, its server errors, a save still running) is let go.
   */
  get form(): HTMLFormElement | null { return this.#adopt(); }

  #adopt(): HTMLFormElement | null {
    const now = this.querySelector('form');
    const old = this.#form;
    if (now === old) return now;
    this.#form = now;
    if (old) {
      old.querySelector('.pm-form-summary')?.remove();
      this.#clear();
      // Its save may still answer: the busy state it put on is taken off now, and the answer finds nothing to do.
      if (this.#busy) this.#setBusy(false, old);
      this.#save = null;
    }
    // The helper shows the problems itself: without this the browser checks first and never sends `submit`.
    now?.setAttribute('novalidate', '');
    return now;
  }
  /** True while a `waitUntil` promise is pending. */
  get busy() { return this.#busy; }

  #unwatch?: VoidFunction;
  connectedCallback() {
    this.#unwatch = watchLanguage(this, () => queueMicrotask(() => this.#updateSummary?.()));
    this.addEventListener('submit', this.#onSubmit, true);
    this.addEventListener('reset', this.#onReset);
    for (const type of EDITS) this.addEventListener(type, this.#onEdit);
    // Children can arrive after the element (the parser, a framework's render): look now and at every change.
    this.#adopt();
    this.#swap = new MutationObserver(() => { this.#adopt(); });
    this.#swap.observe(this, { childList: true, subtree: true });
  }
  disconnectedCallback() { this.#unwatch?.();
    this.#swap?.disconnect();
    this.removeEventListener('submit', this.#onSubmit, true);
    this.removeEventListener('reset', this.#onReset);
    for (const type of EDITS) this.removeEventListener(type, this.#onEdit);
  }

  #fields(): Field[] { return this.form ? ([...this.form.elements] as Field[]).filter((el) => typeof el.checkValidity === 'function' && el.willValidate !== false) : []; }
  #labelOf(el: Field) {
    return el.label || el.getAttribute('aria-label') || (el as unknown as HTMLInputElement).labels?.[0]?.textContent?.trim() || el.getAttribute('name') || translate(this, 'Field');
  }

  /**
   * A server error disappears as soon as its field is edited: at once while typing, and for a control whose value is
   * chosen (a date, an option, a file, a signature) when the form sends another one. A `change` alone is not an edit:
   * a text field sends one as focus leaves it for the summary, for what was typed before the save.
   */
  #onEdit = (e: Event) => {
    const el = e.target as Field;
    const shown = this.#server.get(el);
    if (shown && (e.type.endsWith('input') || !same(this.#sent(el), shown.sent))) this.#forgive(el);
  };
  #sent(el: Field): FormDataEntryValue[] { return this.form ? entries(this.form, null).getAll(el.getAttribute('name') ?? '') : []; }
  /** Take a server error off its field, the way it was put there. */
  #forgive(el: Field) {
    this.#server.get(el)?.undo();
    this.#server.delete(el);
  }
  #onReset = () => { this.#resets++; this.#clear(); };
  /** Reset, the next submit, another form: the summary and every server error go, from the fields too. */
  #clear = () => {
    this.#updateSummary = undefined;
    this.querySelector('.pm-form-summary')?.remove();
    for (const el of [...this.#server.keys()]) this.#forgive(el);
  };

  #updateSummary?: VoidFunction | undefined;
  #summarise(problems: { el: Field; label: string; message: string }[]) {
    this.#updateSummary = undefined;
    this.querySelector('.pm-form-summary')?.remove();
    if (!problems.length) return;
    this.dispatchEvent(new CustomEvent<PmFormEvents['pm-invalid']>('pm-invalid', { bubbles: true, composed: true, detail: { fields: problems.map((p) => ({ name: p.el.getAttribute('name') ?? '', label: p.label, message: p.message })) } }));
    if (this.hasAttribute('no-summary')) { problems[0]!.el.focus(); return; }
    const box = document.createElement('div');
    box.className = 'pm-form-summary';
    box.setAttribute('role', 'alert');
    box.tabIndex = -1;
    const title = document.createElement('strong');
    const names: VoidFunction[] = [];
    this.#updateSummary = () => {
      for (const update of names) update();
      title.textContent = this.getAttribute('summary-title') ?? (problems.length === 1 ? translate(this, 'Please fix 1 field') : translate(this, 'Please fix {n} fields', { n: problems.length }));
    };
    const list = document.createElement('ul');
    for (const p of problems) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = '#';
      names.push(() => {
        const message = messageOf(p.el) || p.message;
        a.textContent = `${this.#labelOf(p.el)}: ${message}`;
      });
      a.addEventListener('click', (e) => { e.preventDefault(); p.el.focus(); p.el.scrollIntoView({ block: 'center', behavior: 'auto' }); });
      li.append(a); list.append(li);
    }
    this.#updateSummary();
    box.append(title, list);
    this.form!.prepend(box);
    box.focus();
  }

  /** Validate every field and show the summary. Returns true when the form is valid. */
  validate(): boolean {
    const problems = this.#fields().filter((el) => !(el.validate ? el.validate() : el.checkValidity())).map((el) => ({ el, label: this.#labelOf(el), message: messageOf(el) || translate(this, 'Please check this value.') }));
    this.#summarise(problems);
    return problems.length === 0;
  }

  /**
   * Show errors from the server: `{ fieldName: 'message' }`. Unknown names are listed in the summary only.
   * Each error stays on its field until the field is edited, the form is reset or it is submitted again.
   */
  setErrors(errors: Record<string, string>) {
    const problems: { el: Field; label: string; message: string }[] = [];
    for (const [name, message] of Object.entries(errors)) {
      const el = this.#fields().find((f) => f.getAttribute('name') === name);
      if (!el) { problems.push({ el: this.form as unknown as Field, label: name, message }); continue; }
      this.#forgive(el);
      if (isNative(el)) {
        // A native control keeps a message until it is taken back: the helper does that on an edit, a reset and
        // the next submit. Otherwise the browser would refuse every later value.
        el.setCustomValidity(message);
        this.#server.set(el, { sent: this.#sent(el), undo: () => el.setCustomValidity('') });
      } else {
        el.error = message;
        // Only its own message: an error the app has set since is the app's.
        this.#server.set(el, { sent: this.#sent(el), undo: () => { if (el.error === message) { el.error = undefined; el.removeAttribute('error'); } } });
      }
      problems.push({ el, label: this.#labelOf(el), message });
    }
    this.#summarise(problems);
  }

  /**
   * Busy while a save runs: every submit button of the form, also one outside it with `form="id"`, is held (a Prismora
   * button loads, a native one is disabled), and handed back after. Only what the helper changed: a button that was
   * disabled or loading already is the app's, and so is one the app disables meanwhile. Enabling them all would offer
   * an action the app had ruled out.
   */
  #setBusy(on: boolean, form: HTMLFormElement | null = this.#form) {
    this.#busy = on;
    if (on) form?.setAttribute('aria-busy', 'true'); else form?.removeAttribute('aria-busy');
    if (on) {
      // A write of `disabled` by the app while the save runs, even of the value it has, is on record here.
      this.#touched = new MutationObserver((changes) => this.#release(changes));
      for (const b of form ? submitButtons(form) : []) {
        const key = holdKey(b);
        if (b[key]) continue;
        b[key] = true;
        this.#held.add(b);
        if (key === 'disabled') this.#touched.observe(b, { attributes: true, attributeFilter: ['disabled'] });
      }
      return;
    }
    this.#release(this.#touched?.takeRecords() ?? []);
    this.#touched?.disconnect();
    for (const b of this.#held) b[holdKey(b)] = false;
    this.#held.clear();
  }

  /** Buttons the app wrote `disabled` on while they were held are no longer the helper's to enable. */
  #release(changes: MutationRecord[]) {
    for (const change of changes) this.#held.delete(change.target as Field);
  }

  #onSubmit = (e: Event) => {
    const form = this.form;
    if (!form || e.target !== form) return;
    if (this.#busy) { e.preventDefault(); return; }
    this.#clear();
    // The button that was pressed, as in a native form: its `formnovalidate` lets an unfinished form through
    // ("Save draft"), and its name and value are part of what is sent. A submit from code has none.
    const submitter = e instanceof SubmitEvent ? e.submitter : null;
    const unchecked = !!submitter && 'formNoValidate' in submitter && submitter.formNoValidate === true;
    if (!unchecked && !this.validate()) { e.preventDefault(); e.stopPropagation(); return; }
    const data = entries(form, submitter);
    const values: FormSubmitDetail['values'] = {};
    for (const key of new Set(data.keys())) { const all = data.getAll(key); values[key] = all.length > 1 ? all : all[0]!; }
    let pending: Promise<unknown> | undefined;
    const ev = new CustomEvent<PmFormEvents['pm-submit']>('pm-submit', { bubbles: true, composed: true, cancelable: true, detail: { form, data, values, waitUntil: (p) => { pending = p; } } });
    const go = this.dispatchEvent(ev);
    if (!go || pending || !form.hasAttribute('action')) e.preventDefault();
    if (!pending) return;
    this.#setBusy(true);
    const save = (this.#save = {});
    // The record and the reset it was sent from: an answer that arrives after either changed is about another one.
    const action = form.getAttribute('action');
    const resets = this.#resets;
    const done = (result: unknown) => {
      // The form was replaced while this ran: the save and its errors were that form's.
      if (this.#save !== save) return;
      this.#save = null;
      this.#setBusy(false);
      const errors = (result as { errors?: Record<string, string> | undefined } | undefined)?.errors;
      if (!errors || typeof errors !== 'object' || this.#resets !== resets || form.getAttribute('action') !== action) return;
      // Only on a field that still holds what was sent: one edited meanwhile holds a value the server never saw.
      const now = entries(form, null);
      const sent = (name: string) => same(data.getAll(name), now.getAll(name)) || !this.#fields().some((f) => f.getAttribute('name') === name);
      const current = Object.fromEntries(Object.entries(errors).filter(([name]) => sent(name)));
      if (Object.keys(current).length) this.setErrors(current);
    };
    pending.then(done, done);
  };
}

/** What the form sends, with the entry of the button that submitted it when it has a name. */
function entries(form: HTMLFormElement, submitter: HTMLElement | null): FormData {
  // The browser refuses a submitter that is not a submit button of this form: then the form alone.
  try { return new FormData(form, submitter); } catch { return new FormData(form); }
}
/** Whether two lists of form entries hold the same values (a file by its name, size and date). */
function same(a: FormDataEntryValue[], b: FormDataEntryValue[]): boolean {
  const key = (v: FormDataEntryValue) => (typeof v === 'string' ? `s:${v}` : `f:${v.name}:${v.size}:${v.lastModified}`);
  return a.length === b.length && a.every((v, i) => { const w = b[i]; return w !== undefined && key(v) === key(w); });
}
/** How a submit button is held while a save runs: a Prismora button shows its spinner, a native one is disabled. */
const holdKey = (b: SubmitButton): 'loading' | 'disabled' => (b.localName === 'pm-button' ? 'loading' : 'disabled');
/** What stops the form in a field. Not every `error` does: one that was about another value no longer counts. */
const messageOf = (el: Field): string => el.validationMessage || (el.validity?.customError && el.error) || '';
/** The events an edit can come with: typing, and a choice (a date or an option is chosen, not typed). */
const EDITS = ['input', 'change', 'pm-input', 'pm-change'] as const;
/** A control of the browser's own (or one with the same API): its error is set with `setCustomValidity`, not with `error`. */
const isNative = (el: Field): el is Field & { setCustomValidity(message: string): void } => 'setCustomValidity' in el && typeof el.setCustomValidity === 'function';

const FORM_ATTRS = { 'no-summary': Boolean, 'summary-title': String } as const;
export interface PmForm extends AttributeProps<typeof FORM_ATTRS> {}
attributeProperties(PmForm, FORM_ATTRS);
tunable(PmForm);
defineElement('pm-form', PmForm, [], [helpersCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-form': PmForm;
  }
}
