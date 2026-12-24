/**
 * What a page or another element writes about a control on the element around it: `aria-haspopup` on a `pm-button`,
 * the id of its tooltip, that its menu is open. A screen reader reads the control in the shadow root, which is what
 * has the focus, and nothing of the element: the control takes them over.
 */
import { byId } from './id-ref';

/** Taken over as they are written. */
const SAME = ['aria-haspopup', 'aria-expanded', 'aria-pressed', 'aria-current'];
/** What the element observes: each change asks for an update. */
export const HOST_ARIA = [...SAME, 'aria-label', 'aria-labelledby', 'aria-describedby'];

/** After each update of `host`: `label` is the name it gives its control, `open` if the popover that it opens is open. */
export function hostAria(host: Element, control: Element | null, label?: string, open?: boolean): void {
  if (!control) return;
  const set = (name: string, value?: string | null) => { if (value) control.setAttribute(name, value); else control.removeAttribute(name); };
  const named = (name: string) => (host.getAttribute(name) ?? '').split(' ').flatMap((id) => byId(host, id) ?? []);
  const text = (all: Element[]) => all.map((el) => el.textContent?.trim()).join(' ');
  for (const name of SAME) set(name, host.getAttribute(name));
  if (open !== undefined && !control.hasAttribute('aria-expanded')) set('aria-expanded', String(open));
  const names = named('aria-labelledby');
  const about = named('aria-describedby');
  set('aria-label', host.getAttribute('aria-label') || label || text(names));
  // An id does not reach into a shadow root, a reference to the element does. A browser without them gets the words.
  if (control.ariaDescribedByElements === undefined) return set('aria-description', text(about));
  control.ariaLabelledByElements = names.length ? names : null;
  control.ariaDescribedByElements = about.length ? about : null;
}
