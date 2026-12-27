import { formFields } from './form-fields';
import { composing } from './composing';
import { shared } from './shared';
import { pressDefaultButton, submitButtons } from './submit-button';

/** Enter presses something around the field has taken for itself (a wizard moves on with them): they submit nothing. */
const claimed = shared('enter', () => new WeakSet<Event>());

/**
 * Take an Enter for a container, from its capturing listener, without stopping the key: the field it was pressed in
 * still gets it first (an open list chooses its option, a date field takes the typed date) and only does not submit
 * the form with it. The container then acts as the key bubbles, unless the field prevented its default.
 */
export function claimEnter(e: KeyboardEvent): void { claimed.add(e); }

/** The types of `<input>` that people type in. HTML: the fields that "block implicit submission". */
const TYPED = /^(text|search|tel|url|email|password|number|date|month|week|time|datetime-local)$/;
/** Whether an element of a form is typed in: a native field, or one of Prismora's by the input in it. */
const isTyped = (el: Element): boolean => {
  const input = el.shadowRoot?.querySelector('[data-control]') ?? el;
  return input instanceof HTMLInputElement && TYPED.test(input.type);
};

/**
 * Enter in a text field submits its form, as it does in a native input. A custom element gets no implicit
 * submission from the browser, so the text fields (input, number input, phone input) add it with this.
 * Enter with a modifier or while composing text does nothing, and in a form without a submit button it sends only
 * what is the one field to type in (a search), as HTML has it: one with two is sent by the page's own button.
 *
 * `done` comes first: the field tells what was typed before the page hears that the form is sent.
 */
export function enterSubmits(host: HTMLElement, form: () => HTMLFormElement | null, done: VoidFunction): void {
  host.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.defaultPrevented || claimed.has(e) || composing(e) || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.composedPath()[0];
    const owner = form();
    if (!owner || !(target instanceof HTMLInputElement) || target.getRootNode() !== host.shadowRoot) return;
    done();
    if (submitButtons(owner).length || formFields(owner).filter(isTyped).length < 2) pressDefaultButton(owner);
  });
}
