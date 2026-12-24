/**
 * Behaviour of the create-account page: field checks, the attempt with a waiting state, an address that already
 * has an account, and the confirmation.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `register` (in data.ts) with a request to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmResult } from '../../components/result';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import type { PmAlert } from '../../components/alert';
import { type SignUpData, register } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, _data: SignUpData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const name = ref<PmInput>('name');
  const email = ref<PmInput>('email');
  const password = ref<PmInput>('password');
  const terms = ref<HTMLElement & { checked: boolean; error?: string; focus(): void }>('terms');
  const form = ref<HTMLFormElement>('form');
  const done = ref<PmResult>('done');

  const show = (created: boolean) => keepFocus(() => {
    for (const part of ['form', 'intro']) ref(part).hidden = created;
    done.hidden = !created;
  }, () => (created ? done : email));

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    ref<PmAlert>('taken').hidden = true;
    const address = email.value.trim();
    name.error = name.value.trim() ? '' : 'Enter your name.';
    email.error = !address ? 'Enter your work email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    password.error = password.value.length >= 12 ? '' : `Use at least 12 characters (${password.value.length} so far).`;
    terms.error = terms.checked ? '' : 'Agree to the terms to continue.';
    const wrong = [name, email, password, terms].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const answer = await request(() => register(new FormData(form)), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!answer.ok) return;
    if (answer.value.taken) { ref<PmAlert>('taken').hidden = false; email.focus(); return; }
    done.description = `We sent a 6-digit code to ${address}. It works for 10 minutes.`;
    show(true);
  }, on);
  for (const field of [name, email, password]) field.addEventListener('pm-input', () => { if (field.error) field.error = ''; }, on);
  terms.addEventListener('pm-change', () => { if (terms.checked) terms.error = ''; }, on);

  root.addEventListener('click', (e) => {
    if (!closestTarget(e, '[data-action="again"]')) return;
    form.reset();
    show(false);
  }, on);

  return () => off.abort();
}
