import { formFields } from './form-fields';

/** A submit button: the browser's own or `pm-button`. */
export type SubmitButton = HTMLElement & { disabled?: boolean | undefined; loading?: boolean | undefined };

/**
 * The submit buttons of a form, in page order. The form knows them, not the place they stand in: a button outside it
 * with `form="id"` is one of them, and a button inside it that belongs to another form (Delete, beside Save) is not.
 * A picture that is a button (`<input type="image">`) is one too, and the only field that `form.elements` leaves out.
 */
export function submitButtons(form: HTMLFormElement): SubmitButton[] {
  const buttons = formFields(form).filter((el): el is SubmitButton => 'type' in el && el.type === 'submit');
  const root = form.getRootNode();
  const images = [...(root instanceof ShadowRoot ? root : document).querySelectorAll<HTMLInputElement>('input[type="image"]')].filter((el) => el.form === form);
  if (!images.length) return buttons;
  return [...buttons, ...images].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1));
}

/**
 * Submit a form from the keyboard, as the HTML standard says for Enter in a native field ("implicit submission"):
 * press its default button, which is its first submit button, so that the button's name and value are sent with it.
 * While that button is disabled (or loading) nothing is sent, also when another one follows. A form without a submit
 * button is sent as it is: its Save may be a button elsewhere that only a script knows (the footer of a dialog). Enter
 * in one of several fields of such a form does not ask for that (`enterSubmits`), Ctrl+Enter in a text area does.
 */
export function pressDefaultButton(form: HTMLFormElement): void {
  const button = submitButtons(form)[0];
  if (!button) form.requestSubmit();
  else if (!button.disabled && !button.loading && !button.matches(':disabled')) (button.localName === 'pm-button' ? button.shadowRoot?.querySelector('button') : button)?.click();
}
