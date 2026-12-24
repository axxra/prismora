/**
 * Behaviour of the coming-soon page: the waitlist form is checked, an address that is already on the list is
 * refused, joining shows your place and an invite link, and the badge changes when the countdown ends.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `join` (in data.ts) with a request to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmSegmented } from '../../components/segmented';
import type { PmResult } from '../../components/result';
import type { PmInput } from '../../components/input';
import type { PmCountdown } from '../../components/countdown';
import type { PmCopyButton } from '../../components/copy-button';
import type { PmButton } from '../../components/button';
import type { PmBadge } from '../../components/badge';
import { toast } from '../../toast';
import { type ComingSoonData, join } from './data';
import { formatNumber } from '../../utils/format';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: ComingSoonData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const form = ref<HTMLFormElement>('form');
  const email = ref<PmInput>('email');
  const done = ref<PmResult>('done');

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    // Taken now: the form can say something else by the time the answer comes.
    const tablet = data.platforms.find((p) => p.value === (ref<PmSegmented>('platform').value || data.platform))?.label ?? '';
    const joined = await request(() => join(new FormData(form)), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!joined.ok) return;
    const { ok, place } = joined.value;
    if (!ok) { email.error = `${address} is already on the list.`; email.focus(); return; }
    done.description = `You are number ${formatNumber(place, {}, 'en-US')}. We write to ${address} when the ${tablet === 'Both' ? 'apps are' : `${tablet} app is`} ready.`;
    ref<PmCopyButton>('invite').value = `https://lumen.example/tablet?invite=${place}`;
    ref('waiting').textContent = `${formatNumber(place, {}, 'en-US')} people are on the list`;
    keepFocus(() => { form.hidden = true; done.hidden = false; }, () => done);
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  root.addEventListener('click', (e) => {
    if (!closestTarget(e, '[data-action="again"]')) return;
    form.reset();
    keepFocus(() => { done.hidden = true; form.hidden = false; }, () => email);
  }, on);
  root.addEventListener('pm-copy', () => toast({ title: 'Invite link copied', description: 'Each friend who joins moves you up ten places.', id: 'invite' }), on);
  ref<PmCountdown>('countdown').addEventListener('pm-complete', () => Object.assign(ref<PmBadge>('badge'), { tone: 'success', textContent: 'It is live' }), on);

  return () => off.abort();
}
