/**
 * What a control says of its own value, for a framework that checks a form itself.
 *
 * Angular turns the browser's check off (`novalidate`) and asks its own validators. None of those knows that a box which has
 * to be ticked is not, or that a number is over the `max` of its field: they look at native fields only. The element knows,
 * so the wrapper asks it.
 *
 * The app's `error` is no problem of the value there (`stops` in field-error.ts). An app sets it from what the form says,
 * as `[error]="name.invalid ? 'Your name, please' : ''"`: the field would be wrong because it was wrong. It is shown as ever.
 *
 * Only the wrapper loads this, on the server too: nothing is imported here.
 */

/** A form control as its framework sees it, also before its script has come. */
export interface Checked extends HTMLElement {
  /** Called each time the control checks its value, for the text that stops the form in place of the app's `error`: none. */
  __pmCheck?: () => string;
  readonly validity?: ValidityState;
  readonly validationMessage?: string;
  readonly willValidate?: boolean;
}

/**
 * Asks a control for the problem of its value, `null` when there is none. It has the name and the shape that Angular's own
 * validators give it (`required`, `min`, `max`), or its name in `ValidityState` with the element's message.
 * `changed` is called when the control finds another problem than it was asked about last, as after a new `max`.
 */
export function ownCheck(el: Checked, changed: () => void): (value: unknown) => Record<string, unknown> | null {
  let told = '';
  let waiting = false;
  const message = () => (el.willValidate !== false && el.validationMessage) || '';
  el.__pmCheck = () => {
    // Later: a framework is not told of a change while it draws. Asking checks the value again, which is no news.
    if (!waiting) queueMicrotask(() => {
      const now = message();
      waiting = false;
      if (now !== told) changed();
    });
    waiting = true;
    return '';
  };
  return (actual) => {
    told = message();
    const { validity } = el;
    if (!told || !validity) return null;
    if (validity.valueMissing) return { required: true };
    for (const [flag, limit] of [['rangeOverflow', 'max'], ['rangeUnderflow', 'min']] as const) {
      if (validity[flag]) return { [limit]: { [limit]: Reflect.get(el, limit), actual } };
    }
    for (const flag in validity) if (Reflect.get(validity, flag)) return { [flag]: told };
    return null;
  };
}
