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
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: VerifyData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const code = ref<PmPinInput>('code');
  const submit = ref<PmButton>('submit');
  const again = ref<PmButton>('resend');
  let left = data.tries;
  let app = false;
  /** Counts the codes that were asked for: a wrong one that is answered after the next was asked for costs no try. */
  let round = 0;
  let timer: ReturnType<typeof setInterval> | undefined;

  const lock = (locked: boolean) => {
    ref<PmAlert>('locked').hidden = !locked;
    code.disabled = locked;
    submit.disabled = locked;
  };

  /* ---- Checking the code ---- */
  const verify = async () => {
    if (code.disabled) return;
    if (!/^\d{6}$/.test(code.value)) { code.error = 'Enter all 6 digits.'; code.focus(); return; }
    const trusted = ref<PmCheckbox>('trust').checked;
    const mine = round;
    const answer = await request(() => check(code.value, trusted), { button: submit, failed: ref('failed'), signal: off.signal });
    if (answer.ok && answer.value) {
      const done = ref<PmResult>('done');
      done.description = trusted ? 'This device is trusted for 30 days.' : 'You are asked for a code again next time.';
      keepFocus(() => {
        for (const part of ['form', 'intro', 'help', 'locked']) ref(part).hidden = true;
        done.hidden = false;
      }, () => done);
      return;
    }
    if (mine !== round) { ref('failed').hidden = true; return; }
    if (!answer.ok) return;
    left -= 1;
    code.value = '';
    if (left <= 0) { code.error = ''; keepFocus(() => lock(true), () => ref('unlock')); return; }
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
  /** Ask for the next code: the app's, or the one on the phone. */
  const askFor = (inApp: boolean, lead: string) => {
    round++;
    app = inApp;
    ref('title').textContent = app ? 'Open your authenticator app' : 'Check your phone';
    ref('lead').textContent = lead;
    ref<PmButton>('method').textContent = app ? 'Send a code to my phone' : 'Use an authenticator app';
    again.hidden = app;
    ref('failed').hidden = true;
    Object.assign(code, { value: '', error: '' });
    code.focus();
  };
  const actions: Record<string, (button: PmButton) => void | Promise<void>> = {
    resend: async (button) => {
      const sent = await request(resend, { button, failed: ref('failed'), signal: off.signal });
      if (!sent.ok) return;
      left = data.tries;
      lock(false);
      wait();
      askFor(false, `We sent a new code to ${data.phone}. It works for 10 minutes.`);
    },
    method: () => askFor(!app, app ? `Enter the 6-digit code we sent to ${data.phone}. It works for 10 minutes.` : 'Enter the 6-digit code the app shows for Lumen.'),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<PmButton>(e, '[data-action]');
    if (button && !button.disabled) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button));
  }, on);

  return () => { off.abort(); clearInterval(timer); };
}
