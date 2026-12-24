/**
 * Behaviour of the invitation page: a new account (name and password, checked) or the signed-in one, accepting,
 * declining after a confirmation, and asking for a new link when this one has expired.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `answer` (in data.ts) with requests to your server.
 */
import type { PmSegmented } from '../../components/segmented';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type InvitationData, answer } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: InvitationData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const account = ref<PmSegmented>('account');
  const name = ref<PmInput>('name');
  const password = ref<PmInput>('password');
  const accept = ref<PmButton>('accept');
  const decline = ref<PmButton>('decline');

  /* ---- New account or the signed-in one ---- */
  // The choice only picks what the page shows. Who is signed in is your server's answer (`data.me`), not the page's.
  const signedIn = () => account.value === 'signed-in';
  const sync = () => {
    ref('new').hidden = signedIn();
    ref('signed-in').hidden = !signedIn();
    for (const f of [name, password]) Object.assign(f, { disabled: signedIn(), error: '' });
  };
  account.addEventListener('pm-change', sync, on);
  sync();

  /* ---- One answer at a time: the other button waits meanwhile. The result replaces the invitation ---- */
  const reply = async (button: PmButton, other: PmButton, run: () => Promise<void>, part: 'joined' | 'declined') => {
    if (button.loading) return;
    other.disabled = true;
    const sent = await request(run, { button, failed: ref('failed'), signal: off.signal });
    other.disabled = false;
    if (sent.ok) keepFocus(() => { ref('invite').hidden = true; ref(part).hidden = false; }, () => ref(part));
  };

  /* ---- Accepting: a new account needs a name and a password of 12 characters ---- */
  const form = ref<HTMLFormElement>('form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!signedIn()) {
      name.error = name.value.trim() ? '' : 'Enter your name.';
      password.error = password.value.length >= 12 ? '' : password.value ? 'Use at least 12 characters.' : 'Choose a password.';
      const bad = [name, password].find((f) => f.error);
      if (bad) { bad.focus(); return; }
    }
    void reply(accept, decline, () => answer('accept', signedIn() ? undefined : new FormData(form)), 'joined');
  }, on);
  for (const f of [name, password]) f.addEventListener('pm-input', () => { f.error = ''; }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    decline: async () => {
      const ok = await confirm({ title: `Decline the invitation to ${data.invite.workspace}?`, description: `${data.invite.from} is told, and this link stops working.`, confirmLabel: 'Decline', tone: 'danger' });
      if (!ok || off.signal.aborted) return;
      await reply(decline, accept, () => answer('decline'), 'declined');
    },
    ask: async () => {
      const ask = ref<PmButton>('ask');
      const asked = await request(() => answer('ask'), { button: ask, signal: off.signal });
      if (off.signal.aborted) return;
      if (!asked.ok) { toast({ title: 'The request was not sent', description: 'Check your connection and try again.', tone: 'danger' }); return; }
      keepFocus(() => { ask.disabled = true; }, () => ref('expired'));
      toast({ title: 'Request sent', description: `${data.invite.from} gets an email asking for a new invitation.`, tone: 'success' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  return () => off.abort();
}
