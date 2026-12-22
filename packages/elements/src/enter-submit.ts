import { composing } from './composing';
import { shared } from './shared';

/** Enter presses something around the field has taken for itself (a wizard moves on with them): they submit nothing. */
const claimed = shared('enter', () => new WeakSet<Event>());

/**
 * Take an Enter for a container, from its capturing listener, without stopping the key: the field it was pressed in
 * still gets it first (an open list chooses its option, a date field takes the typed date) and only does not submit
 * the form with it. The container then acts as the key bubbles, unless the field prevented its default.
 */
export function claimEnter(e: KeyboardEvent): void { claimed.add(e); }

/**
 * Enter in a text field submits its form, as it does in a native input. A custom element gets no implicit
 * submission from the browser, so the text fields (input, number input, phone input) add it with this.
 * A disabled submit button blocks it, as in HTML; Enter with a modifier or while composing text does nothing.
 */
export function enterSubmits(host: HTMLElement, form: () => HTMLFormElement | null): void {
  host.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.defaultPrevented || claimed.has(e) || composing(e) || e.shiftKey || e.ctrlKey || e.metaKey || e.altKey) return;
    const target = e.composedPath()[0];
    const owner = form();
    if (!owner || !(target instanceof HTMLInputElement) || target.getRootNode() !== host.shadowRoot) return;
    const submit = owner.querySelector<HTMLElement & { disabled?: boolean; loading?: boolean }>('pm-button[type="submit"], button[type="submit"], input[type="submit"], button:not([type])');
    if (!submit) { owner.requestSubmit(); return; }
    if (submit.disabled || submit.loading || submit.matches(':disabled')) return;
    if (submit.localName === 'pm-button') submit.shadowRoot?.querySelector('button')?.click();
    else submit.click();
  });
}
