/**
 * Behaviour of the status page: the 30 / 90 day switch recalculates every component's uptime and redraws the daily
 * bars, Refresh shows the loading state and checks again (with the error state and Try again), and the subscribe
 * form is checked and can be undone.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real page Refresh asks your monitoring for the latest state, and subscribing is a request to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmSegmented } from '../../components/segmented';
import type { PmInput } from '../../components/input';
import type { PmChart } from '../../components/chart';
import type { PmButton } from '../../components/button';
import type { PmAlert } from '../../components/alert';
import { toast } from '../../toast';
import { type StatusData, dayLabels, reload, subscribe, uptime } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: StatusData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const region = ref('region');
  const period = ref<PmSegmented>('period');
  const chart = ref<PmChart>('bars');

  /* ---- Period: uptime per component, the average and the daily bars ---- */
  const show = () => {
    const days = Number(period.value) || data.days;
    for (const c of data.components) {
      const cell = root.querySelector<HTMLElement>(`[data-uptime="${c.id}"]`);
      if (cell) cell.textContent = uptime(c, days);
    }
    const average = data.components.reduce((sum, c) => sum + Number.parseFloat(uptime(c, days)), 0) / data.components.length;
    ref('average').textContent = `${average.toFixed(2)}%`;
    ref('average-label').textContent = `Average uptime, last ${days} days`;
    chart.label = `Uptime per day of each component, last ${days} days`;
    chart.labels = dayLabels(days);
    chart.series = data.components.map((c) => ({ name: c.name, values: c.downtime.slice(-days).map((m) => Math.round((100 - (m / 1440) * 100) * 100) / 100) }));
  };
  period.addEventListener('pm-change', show, on);

  /* ---- Refresh and "Try again" ask for the status again ---- */
  let checks = 0;
  const refresh = async () => {
    if (!(await request(reload, { region, signal: off.signal })).ok) return;
    checks++;
    ref('checked').textContent = checks === 1 ? 'Checked just now' : `Checked just now (${checks} times this visit)`;
    show();
  };

  /* ---- Subscribe ---- */
  const email = ref<PmInput>('email');
  const form = ref<HTMLFormElement>('form');
  const subscribed = ref<PmAlert>('subscribed');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    if (email.error) { email.focus(); return; }
    const sent = await request(() => subscribe(address), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!sent.ok) return;
    ref('subscribed-text').textContent = `Updates on incidents and maintenance go to ${address}.`;
    keepFocus(() => { form.hidden = true; subscribed.hidden = false; }, () => subscribed);
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);

  const actions: Record<string, () => void> = {
    refresh: () => void refresh(),
    unsubscribe: () => {
      form.hidden = false;
      subscribed.hidden = true;
      email.value = '';
      email.focus();
      toast({ title: 'You will not get updates', id: 'status-subscribe' });
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => off.abort();
}
