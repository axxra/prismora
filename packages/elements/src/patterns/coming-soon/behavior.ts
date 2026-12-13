/**
 * Behaviour of the coming-soon page: the waitlist form is checked, an address that is already on the list is
 * refused, joining shows your place and an invite link, and the badge changes when the countdown ends.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `join` (in data.ts) with a request to your server.
 */
import { toast } from '../../toast';
import { type ComingSoonData, join } from './data';
import { formatNumber } from '../../utils/format';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: ComingSoonData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const form = ref<HTMLFormElement>('form');
  const email = ref<Field>('email');
  const submit = ref<HTMLElement & { loading: boolean; focus(): void }>('submit');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    submit.loading = true;
    const { ok, place } = await join(address);
    if (off.signal.aborted) return;
    submit.loading = false;
    if (!ok) { email.error = `${address} is already on the list.`; email.focus(); return; }
    const phone = data.platforms.find((p) => p.value === (ref<Field>('platform').value || data.platform))?.label ?? '';
    ref<HTMLElement & { description?: string }>('done').description = `You are number ${formatNumber(place, {}, 'en-US')}. We write to ${address} when the ${phone === 'Both' ? 'apps are' : `${phone} app is`} ready.`;
    (ref('invite') as HTMLElement & { value: string }).value = `https://lumen.example/mobile?invite=${place}`;
    ref('waiting').textContent = `${formatNumber(place, {}, 'en-US')} people are on the list`;
    form.hidden = true;
    ref('done').hidden = false;
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  root.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-action="again"]')) return;
    submit.focus();
    form.reset();
    ref('done').hidden = true;
    form.hidden = false;
    email.focus();
  }, on);
  root.addEventListener('pm-copy', () => toast({ title: 'Invite link copied', description: 'Each friend who joins moves you up ten places.', id: 'invite' }), on);
  ref('countdown').addEventListener('pm-complete', () => Object.assign(ref('badge'), { tone: 'success', textContent: 'It is live' }), on);

  return () => off.abort();
}
