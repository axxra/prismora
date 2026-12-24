/**
 * Behaviour of the order tracking page: Refresh asks for new scans (the loading state, then the next scan on the
 * timeline, the steps, the map and the headline follow it), the error state's Try again, the delivery change form
 * (checked, then the details follow) and the "text me" switch.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real store, Refresh asks your carrier's API and the delivery change is a request to your server.
 */
import type { PmTimeline } from '../../components/timeline';
import type { PmSwitch } from '../../components/switch';
import type { PmSteps } from '../../components/steps';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmInput } from '../../components/input';
import type { PmBadge } from '../../components/badge';
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';
import { type ScanEvent, type TrackingData, loadScans } from './data';
import { optionOf } from '../../utils/collection';

export function setup(root: HTMLElement, data: TrackingData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  // A top-layer dialog may be rendered outside the page root in an app: look in the document too.
  const ref = <T extends Element = HTMLElement>(name: string) => (root.querySelector(`[data-ref="${name}"]`) ? refs(root)<T>(name) : refs(document)<T>(name));
  const region = ref('region');
  let last = data.events[0]?.datetime ?? '';

  /* ---- A new scan: on the timeline, the steps, the map and the headline ---- */
  const show = (scan: ScanEvent) => {
    const item = Object.assign(document.createElement('pm-timeline-item'), { heading: scan.heading, time: scan.time, datetime: scan.datetime, icon: scan.icon });
    item.textContent = scan.place;
    ref<PmTimeline>('timeline').prepend(item);
    const done = scan.step === data.steps.length - 1;
    ref<PmSteps>('steps').current = done ? data.steps.length : scan.step;
    ref('map').setAttribute('aria-label', scan.map);
    ref('place').textContent = scan.place;
    ref('headline').textContent = done ? 'Delivered' : scan.step === 3 ? 'Out for delivery today' : data.headline;
    Object.assign(ref<PmBadge>('status'), done ? { tone: 'success', textContent: 'Delivered' } : { tone: 'info', textContent: scan.step === 3 ? 'Out for delivery' : data.status });
    if (done) for (const el of root.querySelectorAll<HTMLElement & { disabled: boolean }>('[data-action="change"], [data-ref="notify"]')) el.disabled = true;
  };

  /* ---- Refresh: whatever the carrier reported since the last scan ---- */
  const refresh = async () => {
    const answer = await request(() => loadScans(last), { region, signal: off.signal });
    if (!answer.ok) return;
    for (const scan of answer.value) { show(scan); last = scan.datetime; }
    const newest = answer.value.at(-1);
    toast({ title: newest ? newest.heading : 'No new updates', description: newest ? newest.place : 'We check with the carrier every 15 minutes.', id: 'tracking', tone: newest ? 'info' : 'neutral' });
  };

  /* ---- Text me when it is close ---- */
  const notify = ref<PmSwitch>('notify');
  notify.addEventListener('pm-change', () => toast({ title: notify.checked ? 'We will text you when the van is 3 stops away' : 'No text messages for this order', id: 'notify' }), on);

  /* ---- Change the delivery: checked, then the details follow ---- */
  const dialog = ref<PmDialog>('change-dialog');
  const choice = ref<PmRadioGroup>('choice');
  const detail = ref<PmInput>('detail');
  const follow = () => {
    const kind = choice.value;
    detail.hidden = kind !== 'neighbour' && kind !== 'safe';
    detail.required = !detail.hidden;
    detail.label = kind === 'neighbour' ? 'Neighbour’s house number and name' : 'Where should the driver leave it?';
    detail.error = '';
  };
  choice.addEventListener('pm-change', follow, on);
  const save = () => {
    const option = optionOf(data.deliveries, choice.value);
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
    refresh: () => void refresh(),
    retry: () => void refresh(),
    change: () => { follow(); void dialog.show(); },
    'cancel-change': () => void dialog.close(),
    'save-change': save,
  };
  const onClick = (e: Event) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  };
  root.addEventListener('click', onClick, on);
  if (!root.contains(dialog)) dialog.addEventListener('click', onClick, on);

  return () => off.abort();
}
