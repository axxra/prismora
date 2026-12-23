/**
 * Behaviour of the sign-in page: field checks, a sign-in attempt with a waiting state, the failed and the signed-in
 * states, the single sign-on step (email only, then handed over to the company's sign-in page) and a check that
 * this device can use passkeys.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `check` and `startSso` (in data.ts) with requests to your server. Only `check` ends in "signed in":
 * single sign-on ends by sending the visitor away, and your server signs them in when they come back.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmResult } from '../../components/result';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import type { PmAlert } from '../../components/alert';
import { type SignInData, check, startSso } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

const UNREACHABLE = 'We could not reach the server. Check your connection and try again.';

export function setup(root: HTMLElement, data: SignInData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const email = ref<PmInput>('email');
  const password = ref<PmInput>('password');
  const submit = ref<PmButton>('submit');
  const form = ref<HTMLFormElement>('form');
  let sso = false;
  /** Counts the attempts: the answer to one that was left (another way was chosen meanwhile) is dropped. */
  let attempt = 0;
  let handingOver = false;

  const fail = (message = '') => {
    ref('error-text').textContent = message;
    ref<PmAlert>('error').hidden = !message;
  };
  const notice = (message = '') => {
    ref('notice-text').textContent = message;
    ref<PmAlert>('notice').hidden = !message;
  };
  const validEmail = () => {
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    return !email.error;
  };
  const signedIn = (how: string) => {
    const done = ref<PmResult>('done');
    done.description = how;
    keepFocus(() => {
      for (const name of ['form', 'other', 'intro', 'error', 'notice']) ref(name).hidden = true;
      done.hidden = false;
    }, () => done);
  };

  /* ---- Single sign-on: only the email is asked; the company's sign-in page takes over ---- */
  /** Waiting for the company's sign-in page: the form is busy until the visitor leaves, or goes back to the password. */
  const handOver = (busy: boolean) => {
    handingOver = busy;
    submit.loading = busy;
    email.readonly = busy;
    ref<PmButton>('passkey').disabled = busy;
    form.setAttribute('aria-busy', String(busy));
  };
  const setSso = (value: boolean) => {
    attempt++;
    if (handingOver) handOver(false);
    sso = value;
    ref('password-part').hidden = sso;
    submit.textContent = sso ? 'Continue with single sign-on' : 'Sign in';
    ref<PmButton>('sso').textContent = sso ? 'Use a password instead' : 'Use single sign-on';
    fail();
    notice(sso ? 'Enter your work email. We send you to your company’s sign-in page.' : '');
    email.focus();
  };

  /* ---- The form ---- */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (handingOver) return;
    fail();
    const okEmail = validEmail();
    if (!sso) password.error = password.value ? '' : 'Enter your password.';
    if (!okEmail) { email.focus(); return; }
    if (!sso && password.error) { password.focus(); return; }
    const address = email.value.trim();
    const mine = ++attempt;
    if (sso) {
      handOver(true);
      const start = await request(() => startSso(address, data.ssoDomains));
      // Left the page, or went back to the password, while the answer was on its way.
      if (off.signal.aborted || mine !== attempt) return;
      if (!start.ok) { handOver(false); fail(UNREACHABLE); return; }
      if (!start.value.ok) { handOver(false); fail(start.value.message); return; }
      // The visitor is not signed in: they are sent to their company's sign-in page, and your server signs them in
      // when the identity provider sends them back. In your app: location.assign(start.value.url). The demo stays here,
      // busy; "Use a password instead" brings the form back.
      notice(`Taking you to ${start.value.domain}’s sign-in page…`);
      return;
    }
    const answer = await request(() => check(new FormData(form)), { button: submit, signal: off.signal });
    if (off.signal.aborted || mine !== attempt) return;
    if (!answer.ok) { fail(UNREACHABLE); return; }
    if (answer.value.ok) signedIn(`Signed in as ${address}.`);
    else { fail(answer.value.message); password.value = ''; password.focus(); }
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);
  password.addEventListener('pm-input', () => { if (password.error) password.error = ''; }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    sso: () => setSso(!sso),
    passkey: async () => {
      const button = ref<PmButton>('passkey');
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
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  return () => off.abort();
}
