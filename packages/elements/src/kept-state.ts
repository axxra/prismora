/** The `autocomplete` words of a value that nobody is to find in the field later. */
const SECRET = /\b(off|one-time-code|password)\b/i;
/** What a text starts with that a field has signed. */
const SIGNED = 'pm:';

/** Whether the page says with `autocomplete` that the browser is not to remember what is in the field. */
export const isSecret = (el: HTMLElement): boolean => SECRET.test(String(Reflect.get(el, 'autocomplete') ?? el.getAttribute('autocomplete')));

/**
 * The form value of a field, and what the browser keeps of the field with its page in the tab's history, to give it
 * back after Back or a reload.
 *
 * The text that is kept is signed with the field's tag and name. Firefox (seen in 162) finds a field by its place in
 * the form at the moment its element was defined. That is after the page was parsed for a module script, one tag
 * after the other, so two fields can have the same place and one is given the text of the other. A field does not
 * take a text that another one signed.
 */
export function keptState(el: HTMLElement, internals: ElementInternals, secret = () => isSecret(el)) {
  /** What the page gave the field, or false once the browser has given something back. */
  let given: string | false | undefined;
  const signature = () => `${SIGNED}${el.localName} ${el.getAttribute('name')}\n`;
  return {
    /**
     * Write what the form sends, and `text` for the browser to keep. It is given nothing for a secret field, and
     * nothing while the field still holds what the page gave it: as for a native field, the page's own value counts
     * after Back then, which may be a newer one.
     */
    write(value: string | FormData | null, text: string): void {
      given ??= text;
      internals.setFormValue(value, secret() || text === given ? null : signature() + text);
    },
    /**
     * The text in a state that comes back, or undefined when the field is not to take it. Without a signature it is
     * an autofill's, or that of a control which writes its own form value.
     */
    read(state: string, reason?: string): string | undefined {
      const own = signature(), signed = state.startsWith(SIGNED);
      if ((reason === 'restore' && secret()) || (signed && !state.startsWith(own))) return undefined;
      given = false;
      return signed ? state.slice(own.length) : state;
    },
  };
}
