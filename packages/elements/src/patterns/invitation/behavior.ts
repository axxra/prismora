/**
 * Behaviour of the invitation page: a new account (name and password, checked) or the signed-in one, accepting,
 * declining after a confirmation, and asking for a new link when this one has expired.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `answer` (in data.ts) with requests to your server.
 */
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type InvitationData, answer } from './data';

type Field = HTMLElement & { value: string; error?: string; disabled: boolean; focus(): void };
type Button = HTMLElement & { loading: boolean; disabled: boolean };

export function setup(root: HTMLElement, data: InvitationData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const account = ref<Field>('account');
  const name = ref<Field>('name');
  const password = ref<Field>('password');
  const accept = ref<Button>('accept');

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

  /* ---- The result replaces the invitation ---- */
  const finish = (part: 'joined' | 'declined') => {
    ref('invite').hidden = true;
    ref(part).hidden = false;
    ref(part).focus();
  };

  /* ---- Accepting: a new account needs a name and a password of 8 characters ---- */
  ref<HTMLFormElement>('form').addEventListener('submit', async (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (!signedIn()) {
      name.error = name.value.trim() ? '' : 'Enter your name.';
      password.error = password.value.length >= 8 ? '' : password.value ? 'Use at least 8 characters.' : 'Choose a password.';
      const bad = [name, password].find((f) => f.error);
      if (bad) { bad.focus(); return; }
    }
    accept.loading = true;
    await answer();
    if (off.signal.aborted) return;
    accept.loading = false;
    finish('joined');
  }, on);
  for (const f of [name, password]) f.addEventListener('pm-input', () => { f.error = ''; }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    decline: async () => {
      const ok = await confirm({ title: `Decline the invitation to ${data.invite.workspace}?`, description: `${data.invite.from} is told, and this link stops working.`, confirmLabel: 'Decline', tone: 'danger' });
      if (!ok || off.signal.aborted) return;
      await answer();
      if (!off.signal.aborted) finish('declined');
    },
    ask: async () => {
      const ask = ref<Button>('ask');
      ask.loading = true;
      await answer();
      if (off.signal.aborted) return;
      ask.loading = false;
      ask.disabled = true;
      toast({ title: 'Request sent', description: `${data.invite.from} gets an email asking for a new invitation.`, tone: 'success' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const run = button && actions[button.dataset['action']!];
    if (run) void run();
  }, on);

  return () => off.abort();
}
