import { shared } from './shared';

/** Whether somebody is only asking if a field or a form is valid, and the forms that say so (one for the page: an app can load two bundles). */
const state = shared('asking', () => ({ asking: false, forms: new WeakSet<HTMLFormElement>() }));

/** Whether an `invalid` event comes from a script that only asks. */
export const onlyAsked = (): boolean => state.asking;

/** Ask, and show nothing: the `invalid` events that come of it are no news. */
export function quietly(ask: () => boolean): boolean {
  const before = state.asking;
  state.asking = true;
  try { return ask(); } finally { state.asking = before; }
}

/**
 * Tell a field when it is the reason that its form was not sent: it says so then, as a native field does.
 *
 * The browser fires the same `invalid` for a form that is to be sent and for one that a script only asks
 * (`form.checkValidity()` at each key, to turn a button on), and no element can tell the two apart. So the question is
 * marked where it is asked: at the form.
 */
export function hearRefusal(field: HTMLElement, refused: () => void): void {
  field.addEventListener('invalid', () => { if (!state.asking) refused(); });
}

/**
 * For a field that has got a form (`formAssociatedCallback`). A check of the app's own on that form stays, and is the one
 * that is asked. A form with a field named `checkValidity` has that field there instead, and nothing can ask it so.
 */
export function askQuietly(form: HTMLFormElement | null): void {
  if (!form || state.forms.has(form)) return;
  state.forms.add(form);
  const own = typeof form.checkValidity === 'function' ? form.checkValidity : HTMLFormElement.prototype.checkValidity;
  // Not an assignment, which throws where the form has such a field.
  Reflect.defineProperty(form, 'checkValidity', { value: () => quietly(() => own.call(form)), configurable: true, writable: true });
}
