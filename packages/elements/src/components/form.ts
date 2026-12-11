import { SafeHTMLElement, defineElement } from '../base';
import helpersCss from '../styles/helpers';
import { attributeProperties, type AttributeProps } from '../attribute-properties';

type Field = HTMLElement & { name?: string; label?: string; error?: string; validate?: () => boolean; checkValidity(): boolean; validationMessage: string; willValidate?: boolean; loading?: boolean; disabled?: boolean };
export interface FormSubmitDetail {
  form: HTMLFormElement;
  data: FormData;
  /** Field values by name; a name used more than once becomes an array. */
  values: Record<string, FormDataEntryValue | FormDataEntryValue[]>;
  /** Keep the form busy until the promise settles. Resolve or reject with `{ errors: { field: 'message' } }` to show server errors. */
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
 * reloads the page.
 *
 * The `<form>` inside can be replaced while the helper stays (another record, a framework's `key`): the new form is
 * the one that is checked and saved from then on, and a save of the old one that is still running is dropped.
 * @tag pm-form
 * @slot - One `<form>` with Prismora or native controls.
 * @attr {boolean} no-summary - Do not show the error summary; focus the first invalid field instead.
 * @attr {string} summary-title - Heading of the error summary (default "Please fix 2 fields", with the number of fields that have a problem).
 * @fires pm-submit - The form is valid and was submitted.
 * @fires pm-invalid - Submit was blocked. `detail.fields` lists the fields with a problem.
 * @example <pm-form><form><pm-input label="Email" name="email" type="email" required></pm-input><pm-button type="submit">Subscribe</pm-button></form></pm-form>
 */
export class PmForm extends SafeHTMLElement {
  /**
   * Type only: the events this element fires and their detail.
   * @ignore Not a property: it stays out of custom-elements.json.
   */
  declare readonly $events: PmFormEvents;
  /** The form the helper has set up: the first `<form>` inside, as of the last look. */
  #form: HTMLFormElement | null = null;
  #busy = false;
  #server = new Set<Field>();
  /** The save that is running. A save of a form that has since been replaced is not this one, and its answer is dropped. */
  #save: object | null = null;
  /** Sees the form being replaced (a record switch, a framework's `key`) before the next click on Save. */
  #swap?: MutationObserver;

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
      if (this.#busy) { this.#setBusy(false, old); this.#setBusy(false); }
      this.#save = null;
    }
    // The helper shows the problems itself: without this the browser checks first and never sends `submit`.
    now?.setAttribute('novalidate', '');
    return now;
  }
  /** True while a `waitUntil` promise is pending. */
  get busy() { return this.#busy; }

  connectedCallback() {
    if (!this.style.display) this.style.display = 'block';
    this.addEventListener('submit', this.#onSubmit, true);
    this.addEventListener('reset', this.#clear);
    this.addEventListener('pm-input', this.#onEdit);
    this.addEventListener('input', this.#onEdit);
    // Children can arrive after the element (the parser, a framework's render): look now and at every change.
    this.#adopt();
    this.#swap = new MutationObserver(() => { this.#adopt(); });
    this.#swap.observe(this, { childList: true, subtree: true });
  }
  disconnectedCallback() {
    this.#swap?.disconnect();
    this.removeEventListener('submit', this.#onSubmit, true);
    this.removeEventListener('reset', this.#clear);
    this.removeEventListener('pm-input', this.#onEdit);
    this.removeEventListener('input', this.#onEdit);
  }

  #fields(): Field[] { return this.form ? ([...this.form.elements] as Field[]).filter((el) => typeof el.checkValidity === 'function' && el.willValidate !== false) : []; }
  #labelOf(el: Field) {
    return el.label || el.getAttribute('aria-label') || (el as unknown as HTMLInputElement).labels?.[0]?.textContent?.trim() || el.getAttribute('name') || 'Field';
  }

  /** A server error disappears as soon as its field is edited. */
  #onEdit = (e: Event) => {
    const el = e.target as Field;
    if (this.#server.delete(el)) { el.error = undefined; el.removeAttribute('error'); (el as unknown as HTMLInputElement).setCustomValidity?.(''); }
  };
  #clear = () => { this.querySelector('.pm-form-summary')?.remove(); for (const el of this.#server) { el.error = undefined; el.removeAttribute('error'); } this.#server.clear(); };

  #summarise(problems: { el: Field; label: string; message: string }[]) {
    this.querySelector('.pm-form-summary')?.remove();
    if (!problems.length) return;
    this.dispatchEvent(new CustomEvent<PmFormEvents['pm-invalid']>('pm-invalid', { bubbles: true, composed: true, detail: { fields: problems.map((p) => ({ name: p.el.getAttribute('name') ?? '', label: p.label, message: p.message })) } }));
    if (this.hasAttribute('no-summary')) { problems[0]!.el.focus(); return; }
    const box = document.createElement('div');
    box.className = 'pm-form-summary';
    box.setAttribute('role', 'alert');
    box.tabIndex = -1;
    const title = document.createElement('strong');
    title.textContent = this.getAttribute('summary-title') ?? (problems.length === 1 ? 'Please fix 1 field' : `Please fix ${problems.length} fields`);
    const list = document.createElement('ul');
    for (const p of problems) {
      const li = document.createElement('li');
      const a = document.createElement('a');
      a.href = '#';
      a.textContent = `${p.label}: ${p.message}`;
      a.addEventListener('click', (e) => { e.preventDefault(); p.el.focus(); p.el.scrollIntoView({ block: 'center', behavior: 'auto' }); });
      li.append(a); list.append(li);
    }
    box.append(title, list);
    this.form!.prepend(box);
    box.focus();
  }

  /** Validate every field and show the summary. Returns true when the form is valid. */
  validate(): boolean {
    const problems = this.#fields().filter((el) => !(el.validate ? el.validate() : el.checkValidity())).map((el) => ({ el, label: this.#labelOf(el), message: el.error || el.validationMessage || 'Please check this value.' }));
    this.#summarise(problems);
    return problems.length === 0;
  }

  /** Show errors from the server: `{ fieldName: 'message' }`. Unknown names are listed in the summary only. */
  setErrors(errors: Record<string, string>) {
    const problems: { el: Field; label: string; message: string }[] = [];
    for (const [name, message] of Object.entries(errors)) {
      const el = this.#fields().find((f) => f.getAttribute('name') === name);
      if (!el) { problems.push({ el: this.form as unknown as Field, label: name, message }); continue; }
      if ('error' in el) el.error = message; else (el as unknown as HTMLInputElement).setCustomValidity?.(message);
      this.#server.add(el);
      problems.push({ el, label: this.#labelOf(el), message });
    }
    this.#summarise(problems);
  }

  #setBusy(on: boolean, form: HTMLFormElement | null = this.#form) {
    this.#busy = on;
    if (on) form?.setAttribute('aria-busy', 'true'); else form?.removeAttribute('aria-busy');
    // The buttons of the form (also when it has left the page) and, for the form in use, the ones beside it in the helper.
    for (const b of (form === this.#form ? this : form)?.querySelectorAll<Field>('pm-button[type="submit"], button[type="submit"], button:not([type]), input[type="submit"]') ?? []) {
      if (b.localName === 'pm-button') b.loading = on; else b.disabled = on;
    }
  }

  #onSubmit = (e: Event) => {
    const form = this.form;
    if (!form || e.target !== form) return;
    if (this.#busy) { e.preventDefault(); return; }
    this.#clear();
    if (!this.validate()) { e.preventDefault(); e.stopPropagation(); return; }
    const data = new FormData(form);
    const values: FormSubmitDetail['values'] = {};
    for (const key of new Set(data.keys())) { const all = data.getAll(key); values[key] = all.length > 1 ? all : all[0]!; }
    let pending: Promise<unknown> | undefined;
    const ev = new CustomEvent<PmFormEvents['pm-submit']>('pm-submit', { bubbles: true, composed: true, cancelable: true, detail: { form, data, values, waitUntil: (p) => { pending = p; } } });
    const go = this.dispatchEvent(ev);
    if (!go || pending || !form.hasAttribute('action')) e.preventDefault();
    if (!pending) return;
    this.#setBusy(true);
    const save = (this.#save = {});
    const done = (result: unknown) => {
      // The form was replaced while this ran: the save and its errors were that form's.
      if (this.#save !== save) return;
      this.#save = null;
      this.#setBusy(false);
      const errors = (result as { errors?: Record<string, string> } | undefined)?.errors;
      if (errors && typeof errors === 'object') this.setErrors(errors);
    };
    pending.then(done, done);
  };
}

const FORM_ATTRS = { 'no-summary': Boolean, 'summary-title': String } as const;
export interface PmForm extends AttributeProps<typeof FORM_ATTRS> {}
attributeProperties(PmForm, FORM_ATTRS);
defineElement('pm-form', PmForm, [helpersCss]);

declare global {
  interface HTMLElementTagNameMap {
    'pm-form': PmForm;
  }
}
