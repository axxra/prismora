/**
 * Behaviour of the verification page: the code is checked when all six digits are in (or on Verify), wrong codes
 * count down and then lock the form, a new code can be asked for after a wait, and the method can be switched to
 * an authenticator app.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `check` and `resend` (in data.ts) with requests to your server.
 */
import type { PmResult } from '../../components/result';
import type { PmPinInput } from '../../components/pin-input';
import type { PmCheckbox } from '../../components/checkbox';
import type { PmButton } from '../../components/button';
import type { PmAlert } from '../../components/alert';
import { type VerifyData, check, resend } from './data';
import { closestTarget, refs } from '../../utils/dom';


export function setup(root: HTMLElement, data: VerifyData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const code = ref<PmPinInput>('code');
  const submit = ref<PmButton>('submit');
  const again = ref<PmButton>('resend');
  let left = data.tries;
  let app = false;
  let busy = false;
  let timer: ReturnType<typeof setInterval> | undefined;

  const lock = (locked: boolean) => {
    ref<PmAlert>('locked').hidden = !locked;
    code.disabled = locked;
    submit.disabled = locked;
  };

  /* ---- Checking the code ---- */
  const verify = async () => {
    if (busy || code.disabled) return;
    if (!/^\d{6}$/.test(code.value)) { code.error = 'Enter all 6 digits.'; code.focus(); return; }
    busy = true;
    submit.loading = true;
    const right = await check(code.value);
    if (off.signal.aborted) return;
    busy = false;
    submit.loading = false;
    if (right) {
      for (const part of ['form', 'intro', 'demo', 'help', 'locked']) ref(part).hidden = true;
      const trusted = ref<PmCheckbox>('trust').checked;
      ref<PmResult>('done').description = trusted ? 'This device is trusted for 30 days.' : 'You are asked for a code again next time.';
      ref<PmResult>('done').hidden = false;
      return;
    }
    left -= 1;
    code.value = '';
    if (left <= 0) { code.error = ''; lock(true); return; }
    code.error = `That code is not right. ${left} ${left === 1 ? 'try' : 'tries'} left.`;
    code.focus();
  };
  ref<HTMLFormElement>('form').addEventListener('submit', (e) => { e.preventDefault(); void verify(); }, on);
  code.addEventListener('pm-complete', () => void verify(), on);
  code.addEventListener('pm-input', () => { if (code.error && code.value) code.error = ''; }, on);

  /* ---- A new code: allowed again after a wait ---- */
  const wait = () => {
    let seconds = data.wait;
    again.disabled = true;
    again.textContent = `Send a new code in ${seconds} s`;
    clearInterval(timer);
    timer = setInterval(() => {
      seconds -= 1;
      again.textContent = seconds > 0 ? `Send a new code in ${seconds} s` : 'Send a new code';
      if (seconds <= 0) { again.disabled = false; clearInterval(timer); }
    }, 1000);
  };
  const actions: Record<string, () => void | Promise<void>> = {
    resend: async () => {
      if (again.disabled) return;
      again.loading = true;
      await resend();
      if (off.signal.aborted) return;
      again.loading = false;
      left = data.tries;
      lock(false);
      Object.assign(code, { value: '', error: '' });
      ref('lead').textContent = `We sent a new code to ${data.phone}. It works for 10 minutes.`;
      wait();
      code.focus();
    },
    method: () => {
      app = !app;
      ref('title').textContent = app ? 'Open your authenticator app' : 'Check your phone';
      ref('lead').textContent = app ? 'Enter the 6-digit code the app shows for Lumen.' : `Enter the 6-digit code we sent to ${data.phone}. It works for 10 minutes.`;
      ref<PmButton>('method').textContent = app ? 'Send a code to my phone' : 'Use an authenticator app';
      again.hidden = app;
      Object.assign(code, { value: '', error: '' });
      code.focus();
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) void actions[button.dataset['action'] ?? '']?.();
  }, on);

  return () => { off.abort(); clearInterval(timer); };
}
