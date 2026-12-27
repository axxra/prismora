import { formFields } from './form-fields';

/** A field, as far as its `error` goes: any element that knows its form. */
type Field = HTMLElement & { readonly form: HTMLFormElement | null; __pmCheck?: () => string };

/** The fields a person has changed since their form was last sent, and the forms that a person is filling in. */
const changed = new WeakSet<Element>();
/** The forms that were sent: an error that a script sets next is the answer. */
const waiting = new WeakSet<Element>();
/** Of those, the ones that the person goes on in: the next error is the answer, or what the app makes of a change. */
const resumed = new WeakSet<Element>();
const sent = ({ target }: Event) => {
  // `pm-form` checks the fields itself, so its form has a `submit` event also when it is not sent.
  if (!(target instanceof HTMLFormElement) || target.matches(':invalid')) return;
  waiting.add(target);
  resumed.delete(target);
  for (const el of [target, ...formFields(target)]) changed.delete(el);
};

export type FieldError = ReturnType<typeof fieldError>;

/**
 * How long the `error` of a field holds. It is about the value it was set for: once the person changes that, it no
 * longer stops the form. The property stays as the app set it. The text under the field depends on who set it:
 *
 * - the page's HTML: it goes with the change, there may be no script to take it back;
 * - a script: it stays until the script takes it back. A framework does not write a text again that it has written
 *   before, so one that went by itself would be missing when the next save is refused for the same reason.
 *
 * An error that a script sets while the person fills in the form (passwords that differ) is worked out again at each
 * key, and not written while it is the same: it stops the form until the script takes it back. So does an answer that
 * comes when the person has already changed that field again, which looks the same from here.
 *
 * In a form that was sent, and that the person goes on in, an error is taken for the answer. There may have been none, as
 * the form was saved: a field that the app has checked before while the person typed is checked by it now as well.
 */
export function fieldError(field: Field, text: () => string | null | undefined) {
  /** The value is another one now. */
  let over = false;
  /** It came with the page's HTML. */
  let html = false;
  /** It was set while the person was filling in the form. */
  let live = false;
  /** The app checks this field while the person fills in the form. */
  let checked = false;
  /** The last event was typing: a `pm-change` after it says that the typing is done, not that the value changed again. */
  let typing = false;
  const form = () => field.form ?? field;
  /** The text while it is about the value that the field holds. */
  const holds = (): string => (!over && text()) || '';
  /** The field holds another value now. True when that ends the error. */
  const end = (): boolean => !live && !!holds() && (over = true);
  return {
    /** The text while it stops the form. A framework that checks the form itself hears of the check here, and has none (own-check.ts). */
    stops: () => (field.__pmCheck ?? holds)(),
    end,
    /** What is said under the field: the text while it is about the value, else the value's own `problem`, else a text that the script has not taken back. */
    shown: (problem: string | false): string => holds() || problem || (!html && text()) || '',
    /** The property was set (`page`: by the HTML). True when that brings an error back which was over: the text can be the same. */
    set(page: boolean): boolean {
      const again = over;
      over = false;
      html = page;
      live = !page && (changed.has(field) || changed.has(form()) || (checked && resumed.has(form())));
      if (text()) { checked ||= live; waiting.delete(form()); }
      return again;
    },
    /** The field is about to fire `event`. True when the person has changed the value and that ends the error. */
    event(event: string): boolean {
      const typed = event === 'pm-input', done = typing && !typed;
      if (!typed && event !== 'pm-change') return false;
      typing = typed;
      if (done) return false;
      changed.add(field);
      // Another field than the one an answer is about can change before the answer is there.
      (waiting.has(form()) ? resumed : changed).add(form());
      // Heard on its way in, so before `pm-form` and the app: an error that they set then is about what is sent.
      // Adding the same listener again does nothing.
      field.getRootNode().addEventListener('submit', sent, true);
      return end();
    },
    /** The form was reset: the value is back that an error of the page is about, and the one is gone that an answer is about. */
    reset(): void {
      waiting.delete(form());
      resumed.delete(form());
      if (html) over = false; else end();
    },
  };
}
