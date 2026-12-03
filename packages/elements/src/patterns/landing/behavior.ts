/**
 * Behaviour of the landing page: the sign-up form checks the address, then shows a confirmation in its place.
 * Everything else on the page (menu, questions, the moving logos, the typed headline) works by itself.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 */
import type { LandingData } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, _data: LandingData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const form = ref<HTMLFormElement>('signup');
  const email = ref<Field>('email');
  const done = ref<HTMLElement & { description?: string }>('done');

  /* ---- Sign-up: replace this with a request to your API ---- */
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const address = email.value.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) {
      email.error = address ? 'Enter a full email address, like you@company.com.' : 'Enter your work email.';
      email.focus();
      return;
    }
    email.error = '';
    done.description = `We sent a link to ${address}. It is good for one hour.`;
    form.hidden = true;
    done.hidden = false;
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);
  root.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-action="again"]')) return;
    done.hidden = true;
    form.hidden = false;
    email.value = '';
    email.focus();
  }, on);

  return () => off.abort();
}
