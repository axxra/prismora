/**
 * Behaviour of the features page: the job switch narrows the features to one job, the integrations are searched by
 * name or kind, and the sign-up form checks the address before confirming in place. The tabs of the product window,
 * the questions and the menu work by themselves.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmSegmented } from '../../components/segmented';
import type { PmResult } from '../../components/result';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import type { PmEmptyState } from '../../components/empty-state';
import { type FeaturesData, signUp } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: FeaturesData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);

  /* ---- Features by job ---- */
  const job = ref<PmSegmented>('job');
  const showJob = () => {
    const want = job.value || 'all';
    let shown = 0;
    for (const card of root.querySelectorAll<HTMLElement>('[data-ref="features"] [data-job]')) {
      card.hidden = want !== 'all' && card.dataset['job'] !== want;
      if (!card.hidden) shown++;
    }
    const label = data.jobs.find((j) => j.value === want)?.label ?? '';
    ref('feature-count').textContent = want === 'all' ? `${shown} features` : `${shown} features to ${label.toLowerCase()}`;
  };
  job.addEventListener('pm-change', showJob, on);

  /* ---- Integrations: search by name, text or kind ---- */
  const search = ref<PmInput>('integration-search');
  const findIntegrations = () => {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const card of root.querySelectorAll<HTMLElement>('[data-ref="integrations"] [data-integration]')) {
      const text = (card.dataset['integration'] ?? '').toLowerCase();
      card.hidden = !words.every((w) => text.includes(w));
      if (!card.hidden) shown++;
    }
    ref<PmEmptyState>('no-integrations').hidden = shown > 0;
  };
  search.addEventListener('pm-input', findIntegrations, on);
  search.addEventListener('pm-clear', findIntegrations, on);

  /* ---- Sign-up ---- */
  const form = ref<HTMLFormElement>('signup');
  const email = ref<PmInput>('email');
  const done = ref<PmResult>('done');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    if (!isEmailAddress(address)) {
      email.error = address ? 'Enter a full email address, like you@company.com.' : 'Enter your work email.';
      email.focus();
      return;
    }
    email.error = '';
    const sent = await request(() => signUp(address), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!sent.ok) return;
    done.description = `We sent a link to ${address}. It is good for one hour.`;
    keepFocus(() => { form.hidden = true; done.hidden = false; }, () => done);
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  const actions: Record<string, () => void> = {
    'clear-search': () => { search.value = ''; findIntegrations(); search.focus(); },
    again: () => { done.hidden = true; form.hidden = false; email.value = ''; email.focus(); },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => off.abort();
}
