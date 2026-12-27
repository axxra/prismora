import { watchLanguage } from '../watch-ancestors';
import { msg as translate } from '../messages';
import { SafeHTMLElement, defineElement } from '../light-element';
import helpersCss from '../styles/helpers';
import { attributeProperties, type AttributeProps } from '../attribute-properties';
import { parentScope } from '../locale';
import { formFields } from '../form-fields';
import { submitButtons, type SubmitButton } from '../submit-button';
import { focused } from '../focused';
import { pageName } from '../page-label';
import { isAbort } from '../remote';
import { tunable } from '../tuned';

/** A field of the form that can be checked: a native control, or an element that answers like one. */
type Field = HTMLElement & { name?: string | undefined; label?: string; labels?: Iterable<Node> | null; error?: string | undefined; value?: unknown; validate?: (() => boolean) | undefined; checkValidity(): boolean; validity?: ValidityState | undefined; validationMessage?: string | undefined; willValidate?: boolean | undefined; loading?: boolean; disabled?: boolean | undefined };
const isField = (el: EventTarget | null): el is Field => el instanceof HTMLElement && 'checkValidity' in el && typeof el.checkValidity === 'function';
/** To a field that may be in a closed section or tab: that opens first, as for a word the browser finds there. */
function goTo(el: HTMLElement) {
  for (let up: Element | null = el; up; up = parentScope(up)) if (up instanceof HTMLDetailsElement) up.open = true;
  el.dispatchEvent(new Event('beforematch'));
  el.focus();
}

export interface FormSubmitDetail {
  form: HTMLFormElement;
  /** What the form sends, with the entry of the submit button that was pressed when it has a `name`. */
  data: FormData;
  /** Field values by name; a name used more than once becomes an array. */
  values: Record<string, FormDataEntryValue | FormDataEntryValue[]>;
  /**
   * Keep the form busy until the promise settles (all of them, when it is called more than once). Resolve or reject
   * with `{ errors: { field: 'message' } }` to show server errors: each goes on its field only while the field still
   * holds what was sent (not after an edit, a reset, or another record in the form). A message can be a list of texts,
   * and `errors` a list of messages about the whole form. A `Response` with an error status, as `fetch` gives it, is
   * read for its `errors` (JSON). One without them, and any other rejection, is a save that failed: the form says so
   * (see `pm-error`), but for one that your app has called off (an `AbortError`).
   */
  waitUntil(promise: Promise<unknown>): void;
}

export interface PmFormEvents {
  'pm-submit': FormSubmitDetail;
  'pm-invalid': { fields: { name: string; label: string; message: string }[] };
  'pm-error': { error: unknown };
}
/** What is wrong, and in which field. Without one it is about the whole form ("Your card was declined"). */
interface Problem { el?: Field; name: string; label: string; message: string }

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
 * @attr {boolean} no-summary - Do not list the fields with a problem; focus the first of them instead. What is about no field is still said at the top of the form.
 * @attr {string} summary-title - Heading of the error summary (default "Please fix 2 fields", with the number of fields that have a problem).
 * @fires pm-submit - The form is valid and was submitted. Cancel it to keep the browser from sending it to its `action`.
 * @fires pm-invalid - Submit was blocked. `detail.fields` lists the fields with a problem.
 * @fires pm-error - A save given to `waitUntil` failed without `errors` (the network is down, or a `Response` with an error status): `detail.error` is the reason. The form says that nothing was saved, and the reason goes to the page's error reports. Cancel it to say so yourself.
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
  /** The person has changed something since the form was sent. */
  #edited = false;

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
    if (now) now.noValidate = true;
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
    this.#swap = new MutationObserver((changes) => {
      this.#adopt();
      // Another record in the same form: what was said is about the one before.
      if (changes.some(({ target, type, oldValue }) => type === 'attributes' && target === this.#form && oldValue !== this.#form.getAttribute('action'))) this.#clear();
    });
    this.#swap.observe(this, { childList: true, subtree: true, attributeFilter: ['action'], attributeOldValue: true });
  }
  disconnectedCallback() { this.#unwatch?.();
    this.#swap?.disconnect();
    this.removeEventListener('submit', this.#onSubmit, true);
    this.removeEventListener('reset', this.#onReset);
    for (const type of EDITS) this.removeEventListener(type, this.#onEdit);
  }

  #fields(): Field[] { return this.form ? formFields(this.form).filter((el): el is Field => isField(el) && el.willValidate !== false) : []; }
  /** What the page calls the field comes first: the `label` of some elements starts as "Choose". */
  #labelOf(el: Field) {
    return pageName(el) || el.label || el.getAttribute('name') || translate(this, 'Field');
  }

  /**
   * A server error disappears as soon as its field is edited: at once while typing, and for a control whose value is
   * chosen (a date, an option, a file, a signature) when the form sends another one. A `change` alone is not an edit:
   * a text field sends one as focus leaves it for the summary, for what was typed before the save.
   */
  #onEdit = (e: Event) => {
    this.#edited = true;
    const el = e.target;
    if (!isField(el)) return;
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
  /** Tell the app what is wrong, and show it. */
  #refuse(problems: Problem[], stay = false) {
    if (problems.length) this.dispatchEvent(new CustomEvent<PmFormEvents['pm-invalid']>('pm-invalid', { bubbles: true, composed: true, detail: { fields: problems.map(({ name, label, message }) => ({ name, label, message })) } }));
    this.#summarise(problems, stay);
  }
  /**
   * What is about the whole form stands first, as it was said; then the fields, each a link to it. The box takes the
   * focus, or the first field when there is no box. With `stay` the focus stays with a person who has gone on: a screen
   * reader says the message where they are (`role="alert"`).
   */
  #summarise(problems: Problem[], stay = false) {
    this.#updateSummary = undefined;
    this.querySelector('.pm-form-summary')?.remove();
    const fields = problems.flatMap(({ el, message }) => (el ? [{ el, message }] : []));
    const listed = this.hasAttribute('no-summary') ? [] : fields;
    if (!listed.length && fields.length === problems.length) { if (!stay && fields[0]) goTo(fields[0].el); return; }
    const box = document.createElement('div');
    box.className = 'pm-form-summary';
    box.setAttribute('role', 'alert');
    box.tabIndex = -1;
    const texts: VoidFunction[] = [];
    const add = (tag: string, to: Element, text: () => string) => {
      const el = document.createElement(tag);
      texts.push(() => { el.textContent = text(); });
      to.append(el);
      return el;
    };
    for (const { el, message } of problems) if (!el) add('div', box, () => (message === NOT_SAVED ? translate(this, NOT_SAVED) : message));
    if (listed.length) {
      add('strong', box, () => this.getAttribute('summary-title') ?? (listed.length === 1 ? translate(this, 'Please fix 1 field') : translate(this, 'Please fix {n} fields', { n: listed.length })));
      const list = document.createElement('ul');
      for (const { el, message } of listed) {
        const li = document.createElement('li');
        const a = add('a', li, () => `${this.#labelOf(el)}: ${messageOf(el) || message}`);
        a.setAttribute('href', '#');
        a.addEventListener('click', (e) => { e.preventDefault(); goTo(el); el.scrollIntoView({ block: 'center', behavior: 'auto' }); });
        list.append(li);
      }
      box.append(list);
    }
    this.#updateSummary = () => { for (const update of texts) update(); };
    this.#updateSummary();
    this.form?.prepend(box);
    if (!stay) box.focus();
    // Seen by somebody who is still in the form. Another place on the page is not scrolled away.
    else if (this.contains(document.activeElement)) box.scrollIntoView({ block: 'nearest' });
  }

  /** Validate every field and show the summary. Returns true when the form is valid. */
  validate(): boolean {
    const problems = this.#fields().filter((el) => !(el.validate ? el.validate() : el.checkValidity())).map((el) => this.#problem(el, messageOf(el) || translate(this, 'Please check this value.')));
    this.#refuse(problems);
    return problems.length === 0;
  }
  #problem(el: Field, message: string): Problem { return { el, name: el.getAttribute('name') ?? '', label: this.#labelOf(el), message }; }

  /**
   * Show errors from the server: `{ fieldName: 'message' }`, or a list of messages for a field. A message under a name
   * that no field has is about the whole form: it is said at the top of it, as it is. An empty one is no error.
   * Each error stays on its field until the field is edited, the form is reset or it is submitted again.
   */
  setErrors(errors: Record<string, string | readonly string[]>) { this.#show(Object.entries(errors)); }
  #show(errors: [name: string, said: unknown][], stay = false) {
    const problems: Problem[] = [];
    for (const [name, said] of errors) {
      const message = textOf(said);
      if (!message) continue;
      const el = this.#fields().find((f) => f.getAttribute('name') === name);
      if (!el) { problems.push({ name, label: name, message }); continue; }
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
      problems.push(this.#problem(el, message));
    }
    this.#refuse(problems, stay);
  }
  /** A save failed and its answer names no field. */
  #failed(error: unknown): boolean {
    if (!this.dispatchEvent(new CustomEvent<PmFormEvents['pm-error']>('pm-error', { bubbles: true, composed: true, cancelable: true, detail: { error } }))) return false;
    reportError(refused(error) ? new Error(`${error.status} ${error.statusText}`.trim(), { cause: error }) : error);
    return true;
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
    const changed = new Set<Node>(changes.map((change) => change.target));
    for (const b of [...this.#held]) if (changed.has(b)) this.#held.delete(b);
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
    // Each name is a key of its own, also `__proto__`.
    const values: FormSubmitDetail['values'] = Object.fromEntries([...new Set(data.keys())].map((key) => { const [one = '', ...more] = data.getAll(key); return [key, more.length ? [one, ...more] : one]; }));
    const pending: Promise<unknown>[] = [];
    const ev = new CustomEvent<PmFormEvents['pm-submit']>('pm-submit', { bubbles: true, composed: true, cancelable: true, detail: { form, data, values, waitUntil: (p) => { pending.push(Promise.resolve(p).then(answered, (reason) => { if (refused(reason)) return answered(reason); throw reason; })); } } });
    const go = this.dispatchEvent(ev);
    if (!go || pending.length || !form.hasAttribute('action')) e.preventDefault();
    if (!pending.length) return;
    this.#setBusy(true);
    const save = (this.#save = {});
    // The record and the reset it was sent from: an answer that arrives after either changed is about another one.
    const action = form.getAttribute('action');
    const resets = this.#resets;
    const at = focused();
    this.#edited = false;
    void Promise.allSettled(pending).then((answers) => {
      // The form was replaced while this ran: the save and its errors were that form's.
      const mine = this.#save === save;
      if (mine) { this.#save = null; this.#setBusy(false); }
      const errors = answers.map((a) => errorsOf(a.status === 'fulfilled' ? a.value : a.reason));
      // The app hears of each failure, whatever has become of the form.
      const failed = answers.filter((a, i) => a.status === 'rejected' && !errors[i]?.length && !isAbort(a.reason) && this.#failed(a.reason)).length > 0;
      if (!mine || this.#resets !== resets || form.getAttribute('action') !== action) return;
      // Only on a field that still holds what was sent: one edited meanwhile holds a value the server never saw.
      const now = entries(form, null);
      const current = errors.flat().filter(([name]) => same(data.getAll(name), now.getAll(name)) || !this.#fields().some((f) => f.getAttribute('name') === name));
      // The person has gone on by now, to another place or in the form: no letter they type may be lost.
      const focus = focused();
      const stay = this.#edited || (focus !== at && focus !== document.body && focus !== null);
      if (current.length) this.#show(current, stay);
      else if (failed) this.#summarise([{ name: '', label: '', message: NOT_SAVED }], stay);
    });
  };
}

const NOT_SAVED = 'Your changes were not saved. Try again.';
/** What a server says of a field, as a text: many send a list of texts, some a record with a `message`. Nothing said is no error. */
function textOf(said: unknown): string {
  if (said == null) return '';
  if (typeof said !== 'object') return String(said);
  return 'message' in said ? textOf(said.message) : Object.values(said).map(textOf).filter(Boolean).join(' ');
}
/** The errors that an answer names: `{ errors: { field: 'message' } }`, or a list of what is wrong with the whole. */
function errorsOf(answer: unknown): [name: string, message: string][] {
  const errors = answer && typeof answer === 'object' && 'errors' in answer ? answer.errors : undefined;
  // An AggregateError has a list of the reasons there: that is a save that failed.
  if (!errors || answer instanceof Error && Array.isArray(errors)) return [];
  const all: [string, unknown][] = typeof errors === 'object' ? Object.entries(errors) : [['', errors]];
  return all.flatMap(([name, said]) => { const message = textOf(said); return message ? [[name, message]] : []; });
}

/**
 * An answer of `fetch` that says no: that is no rejection by itself. By its status, not by `ok`: an answer that the page
 * may not look into (`no-cors`, `redirect: 'manual'`) is not `ok` either, and nobody knows that it failed.
 */
const refused = (answer: unknown): answer is Response => answer instanceof Response && answer.status >= 400;
/** What was answered: of a response that says no the errors in its JSON, and without them it is a save that failed. */
async function answered(answer: unknown): Promise<unknown> {
  if (!refused(answer)) return answer;
  let said: unknown;
  // Not JSON, or the app reads it itself: then only the status speaks. A save that the app calls off meanwhile is none that failed.
  try { said = await answer.clone().json(); } catch (reason) { if (isAbort(reason)) throw reason; }
  if (errorsOf(said).length) return said;
  throw answer;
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
