/**
 * A form reset, for the framework that owns a control's value.
 *
 * A reset puts a control back to its own default: its `value` attribute, or empty. The app's state does not hear of it.
 * So a framework wrapper leaves a function on its element (`afterReset`), and the element calls it when a form has reset
 * it (register.ts). A `reset` listener would not do: the event comes before the fields are reset, and whatever waits for
 * them comes too late for a handler that resets and saves in one step.
 *
 * Only the wrappers load this, on the server too: nothing is imported here.
 */

/** A form control as a reset sees it: what the wrapper left on it, and `settle` of PmElement, which draws at once. */
export interface Resettable extends Element { __pmReset?(): void; settle?(): void }

/** Have `show` called when a form has reset the control. What it sets is in the form's data before `form.reset()` returns. */
export function afterReset(el: Resettable, show: () => void): void {
  el.__pmReset = () => { show(); el.settle?.(); };
}

/** The properties that hold what a person enters in a control: a reset changes these. */
export const ENTERED = ['value', 'valueAsNumber', 'values', 'checked', 'files', 'strokes', 'blocks'];

/** Show again what the app gives, where the control now holds something else. What the app does not give is the control's own. */
export function showGiven(el: Element, given: Record<string, unknown>): void {
  for (const name of ENTERED) {
    if (given[name] != null && Reflect.get(el, name) !== given[name]) Reflect.set(el, name, given[name]);
  }
}
