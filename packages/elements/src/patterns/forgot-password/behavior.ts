/**
 * Behaviour of the forgot-password page: the address is checked, the link is sent with a waiting state, and it can
 * be sent again after a wait. The answer is the same for every address.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `send` (in data.ts) with a request to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmResult } from '../../components/result';
import type { PmButton } from '../../components/button';
import { type ForgotData, send } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: ForgotData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const email = ref<HTMLElement & { value: string; error?: string; focus(): void }>('email');
  const submit = ref<PmButton>('submit');
  const again = ref<PmButton>('again');
  let address = '';
  let timer: ReturnType<typeof setInterval> | undefined;

  const done = ref<PmResult>('done');
  const show = (sent: boolean) => keepFocus(() => {
    for (const part of ['form', 'intro']) ref(part).hidden = sent;
    done.hidden = !sent;
  }, () => (sent ? done : email));
  /** "Send it again" is allowed after a wait, so the link cannot be asked for in a loop. */
  const wait = () => {
    let seconds = data.wait;
    keepFocus(() => { again.disabled = true; }, () => done);
    again.textContent = `Send it again in ${seconds} s`;
    clearInterval(timer);
    timer = setInterval(() => {
      seconds -= 1;
      again.textContent = seconds > 0 ? `Send it again in ${seconds} s` : 'Send it again';
      if (seconds <= 0) { again.disabled = false; clearInterval(timer); }
    }, 1000);
  };
  const deliver = async (button: PmButton) => {
    const sent = await request(() => send(address), { button, failed: ref('failed'), signal: off.signal });
    // Gone back to the form for another address while the link was sent again: nothing is said about the first one.
    if (button === again && done.hidden) { ref('failed').hidden = true; return; }
    if (!sent.ok) return;
    done.description = `If ${address} has an account, a link is on its way. It works for ${data.minutes} minutes.`;
    show(true);
    wait();
  };

  ref<HTMLFormElement>('form').addEventListener('submit', (e) => {
    e.preventDefault();
    address = email.value.trim();
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    void deliver(submit);
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  root.addEventListener('click', (e) => {
    const action = closestTarget<HTMLElement>(e, '[data-action]')?.dataset['action'];
    if (action === 'again' && !again.disabled) void deliver(again);
    if (action === 'other') { clearInterval(timer); ref('failed').hidden = true; show(false); }
  }, on);

  return () => { off.abort(); clearInterval(timer); };
}
