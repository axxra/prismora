/**
 * Enter in a text field submits its form, as it does in a native input. A custom element gets no implicit
 * submission from the browser, so the text fields (input, number input, phone input) add it with this.
 * A disabled submit button blocks it, as in HTML; Enter with a modifier or while composing text does nothing.
 */
export function enterSubmits(host: HTMLElement, form: () => HTMLFormElement | null): void {
  host.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.defaultPrevented || e.isComposing || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.composedPath()[0];
    const owner = form();
    if (!owner || !(target instanceof HTMLInputElement) || target.getRootNode() !== host.shadowRoot) return;
    const submit = owner.querySelector<HTMLElement & { disabled?: boolean }>('[type="submit"], button:not([type])');
    if (!submit?.disabled) owner.requestSubmit();
  });
}
