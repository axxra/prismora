/**
 * Behaviour of the sign-in page: field checks, a sign-in attempt with a waiting state, the failed and the signed-in
 * states, the single sign-on step (email only) and a check that this device can use passkeys.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `check` (in data.ts) with a request to your server.
 */
import { type SignInData, check } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };
type Button = HTMLElement & { loading: boolean; disabled: boolean };

export function setup(root: HTMLElement, data: SignInData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const email = ref<Field>('email');
  const password = ref<Field>('password');
  const submit = ref<Button>('submit');
  let sso = false;

  const fail = (message = '') => {
    ref('error-text').textContent = message;
    ref('error').hidden = !message;
  };
  const notice = (message = '') => {
    ref('notice-text').textContent = message;
    ref('notice').hidden = !message;
  };
  const validEmail = () => {
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? '' : 'Enter a full email address, like you@company.com.';
    return !email.error;
  };
  const signedIn = (how: string) => {
    for (const name of ['form', 'other', 'intro', 'error', 'notice']) ref(name).hidden = true;
    const done = ref<HTMLElement & { description?: string }>('done');
    done.description = how;
    done.hidden = false;
  };

  /* ---- Single sign-on: only the email is asked; the company's sign-in page takes over ---- */
  const setSso = (value: boolean) => {
    sso = value;
    ref('password-part').hidden = sso;
    submit.textContent = sso ? 'Continue with single sign-on' : 'Sign in';
    ref('sso').textContent = sso ? 'Use a password instead' : 'Use single sign-on';
    fail();
    notice(sso ? 'Enter your work email. We send you to your company’s sign-in page.' : '');
    email.focus();
  };

  /* ---- The form ---- */
  ref<HTMLFormElement>('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    fail();
    const okEmail = validEmail();
    if (!sso) password.error = password.value ? '' : 'Enter your password.';
    if (!okEmail) { email.focus(); return; }
    if (!sso && password.error) { password.focus(); return; }
    const address = email.value.trim();
    if (sso) {
      const domain = address.split('@')[1] ?? '';
      if (!data.ssoDomains.includes(domain)) { fail(`${domain} is not set up for single sign-on. Use your password, or ask your administrator.`); return; }
      signedIn(`Signed in through ${domain}'s identity provider as ${address}.`);
      return;
    }
    submit.loading = true;
    const result = await check(address, password.value);
    if (off.signal.aborted) return;
    submit.loading = false;
    if (result.ok) signedIn(`Signed in as ${address}.`);
    else { fail(result.message); password.value = ''; password.focus(); }
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);
  password.addEventListener('pm-input', () => { if (password.error) password.error = ''; }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    sso: () => setSso(!sso),
    passkey: async () => {
      const button = ref<Button>('passkey');
      button.loading = true;
      let ready = false;
      try { ready = typeof PublicKeyCredential !== 'undefined' && await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); } catch { ready = false; }
      if (off.signal.aborted) return;
      button.loading = false;
      fail();
      // Ask your server for a challenge, then call navigator.credentials.get({ publicKey }) with it.
      notice(ready ? 'This device can use passkeys. No passkey is saved for this site yet: sign in with your password, then add one in Settings.' : 'This device cannot use passkeys. Sign in with your password.');
    },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const run = button && actions[button.dataset['action']!];
    if (run) void run();
  }, on);

  return () => off.abort();
}
