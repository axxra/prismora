import type { ReactiveElement } from 'lit';

/** What a form asks its fields about: what is sent, and whether it may be. */
const ASKED = /^(value|checked|files|options|name|multiple|country|disabled|readonly|error|required|type|pattern|(max|min)?length|min|max|step|range|isDateDisabled)$/;

/**
 * Whether the form has to know now of a property that was just set on a field, as it knows of a native one's: a
 * script that sets a field and reads `new FormData(form)` or calls `form.requestSubmit()` in the same step means
 * that value. The field is drawn after the step, as ever.
 *
 * For `name`, `disabled` and `readonly` the browser goes by the attributes, which Lit writes as it draws: they are
 * written here.
 */
export function countsNow(el: ReactiveElement, key: PropertyKey | undefined): boolean {
  if (!el.hasUpdated || !ASKED.test(String(key))) return false;
  if (key === 'disabled' || key === 'readonly') el.toggleAttribute(key, Boolean(Reflect.get(el, key)));
  if (key === 'name') {
    const name: unknown = Reflect.get(el, key);
    if (name == null) el.removeAttribute(key);
    else if (name !== el.getAttribute(key)) el.setAttribute(key, String(name));
  }
  return true;
}
