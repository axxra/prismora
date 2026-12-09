/**
 * Behaviour of the order tracking page: Refresh asks for new scans (the loading state, then the next scan on the
 * timeline, the steps, the map and the headline follow it), the error state's Try again, the delivery change form
 * (checked, then the details follow) and the "text me" switch.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real store, Refresh asks your carrier's API and the delivery change is a request to your server.
 */
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import type { ScanEvent, TrackingData } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: TrackingData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => (root.querySelector<T>(`[data-ref="${name}"]`) ?? document.querySelector<T>(`[data-ref="${name}"]`))!;
  const region = ref('region');
  const queue: ScanEvent[] = [...data.upcoming];
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* ---- A new scan: on the timeline, the steps, the map and the headline ---- */
  const show = (scan: ScanEvent) => {
    const item = Object.assign(document.createElement('pm-timeline-item'), { heading: scan.heading, time: scan.time, datetime: scan.datetime, icon: scan.icon });
    item.textContent = scan.place;
    ref('timeline').prepend(item);
    const done = scan.step === data.steps.length - 1;
    (ref('steps') as HTMLElement & { current: number }).current = done ? data.steps.length : scan.step;
    ref('map').setAttribute('aria-label', scan.map);
    ref('place').textContent = scan.place;
    ref('headline').textContent = done ? 'Delivered' : scan.step === 3 ? 'Out for delivery today' : data.headline;
    Object.assign(ref('status'), done ? { tone: 'success', textContent: 'Delivered' } : { tone: 'info', textContent: scan.step === 3 ? 'Out for delivery' : data.status });
    if (done) for (const el of root.querySelectorAll<HTMLElement & { disabled: boolean }>('[data-action="change"], [data-ref="notify"]')) el.disabled = true;
  };

  /* ---- Refresh: the loading state, then whatever the carrier reported ---- */
  const refresh = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => {
      region.dataset['state'] = 'ready';
      const next = queue.shift();
      if (next) show(next);
      toast({ title: next ? next.heading : 'No new updates', description: next ? next.place : 'We check with the carrier every 15 minutes.', id: 'tracking', tone: next ? 'info' : 'neutral' });
    }, 600);
  };

  /* ---- Text me when it is close ---- */
  const notify = ref<HTMLElement & { checked: boolean }>('notify');
  notify.addEventListener('pm-change', () => toast({ title: notify.checked ? 'We will text you when the van is 3 stops away' : 'No text messages for this order', id: 'notify' }), on);

  /* ---- Change the delivery: checked, then the details follow ---- */
  const dialog = ref<PmDialog>('change-dialog');
  const choice = ref<Field>('choice');
  const detail = ref<Field & { label: string; hidden: boolean; required: boolean }>('detail');
  const follow = () => {
    const kind = choice.value;
    detail.hidden = kind !== 'neighbour' && kind !== 'safe';
    detail.required = !detail.hidden;
    detail.label = kind === 'neighbour' ? 'Neighbour’s house number and name' : 'Where should the driver leave it?';
    detail.error = '';
  };
  choice.addEventListener('pm-change', follow, on);
  const save = () => {
    const option = data.deliveries.find((d) => d.value === choice.value) ?? data.deliveries[0]!;
    const note = detail.value.trim();
    if (!detail.hidden && note.length < 3) {
      detail.error = choice.value === 'neighbour' ? 'Say which neighbour, such as “14, Grace”.' : 'Describe the place, such as “behind the blue gate”.';
      detail.focus();
      return;
    }
    ref('delivery').textContent = option.value === 'locker' ? option.description : `${option.label}${note && !detail.hidden ? `: ${note}` : ''}`;
    void dialog.close();
    toast({ title: 'Delivery changed', description: `${option.label}. The driver has been told.`, tone: 'success' });
  };
  ref<HTMLFormElement>('change-form').addEventListener('submit', (e) => { e.preventDefault(); save(); }, on);

  const actions: Record<string, () => void> = {
    refresh,
    retry: refresh,
    change: () => { follow(); void dialog.show(); },
    'cancel-change': () => void dialog.close(),
    'save-change': save,
  };
  const onClick = (e: Event) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (button) actions[button.dataset['action']!]?.();
  };
  root.addEventListener('click', onClick, on);
  if (!root.contains(dialog)) dialog.addEventListener('click', onClick, on);

  return () => { clearTimeout(timer); off.abort(); };
}
