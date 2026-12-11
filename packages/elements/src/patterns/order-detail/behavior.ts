/**
 * Behaviour of the order page: shipping with a tracking number, a full refund after a confirmation, team notes in
 * the history, and the loading and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import type { OrderDetailData } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Field = HTMLElement & { value: string; error?: string; checked?: boolean; focus(): void };

export function setup(root: HTMLElement, data: OrderDetailData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);
  const region = ref('region');
  const dialog = ref<PmDialog>('ship-dialog');
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* ---- History: actions and notes go to the top ---- */
  const record = (heading: string, text: string, icon: string, tone: string) => {
    const item = document.createElement('pm-timeline-item');
    for (const [k, v] of [['heading', heading], ['time', 'Just now'], ['icon', icon], ['tone', tone]]) item.setAttribute(k!, v!);
    item.textContent = text;
    ref('history').prepend(item);
  };
  const note = ref<Field>('note');
  ref<HTMLFormElement>('note-form').addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const text = note.value.trim();
    if (!text) { note.error = 'Write a note first.'; note.focus(); return; }
    record('Note', text, 'message-circle', 'accent');
    Object.assign(note, { value: '', error: '' });
  }, on);

  /* ---- Shipping: a carrier and a tracking number ---- */
  const tracking = ref<Field>('tracking-number');
  const ship = () => {
    const number = tracking.value.trim();
    if (number.length < 6) { tracking.error = number ? 'A tracking number has at least 6 characters.' : 'Enter the tracking number.'; tracking.focus(); return; }
    const carrier = ref<Field>('carrier').value;
    ref('fulfilment').textContent = 'Shipped';
    ref('fulfilment').setAttribute('tone', 'info');
    ref('tracking').textContent = `${carrier} ${number}`;
    ref('ship').hidden = true;
    record(`Shipped with ${carrier}`, `Tracking number ${number}.`, 'truck', 'info');
    const told = ref<Field>('notify').checked;
    void dialog.close();
    toast({ title: `Order ${data.order.id} shipped`, description: told ? `${data.customer.name} gets the tracking link by email.` : 'The customer was not emailed.', tone: 'success' });
  };
  tracking.addEventListener('pm-input', () => { tracking.error = ''; }, on);
  ref<HTMLFormElement>('ship-form').addEventListener('submit', (e) => { e.preventDefault(); e.stopPropagation(); ship(); }, on);

  /* ---- Loading and error states: "Try again" shows the skeleton, then the order ---- */
  const retry = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; }, 700);
  };

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    ship: () => { Object.assign(tracking, { value: '', error: '' }); dialog.show(); },
    'close-ship': () => void dialog.close(),
    'save-ship': ship,
    retry,
    refund: async () => {
      const amount = money(data.refundable);
      const ok = await confirm({ title: `Refund order ${data.order.id}?`, description: `${amount} goes back to ${data.card}. This cannot be undone.`, confirmLabel: 'Refund', tone: 'danger' });
      if (!ok || off.signal.aborted) return;
      ref('payment').textContent = 'Refunded';
      ref('payment').setAttribute('tone', 'neutral');
      ref('payment-text').textContent = `${amount} refunded`;
      ref('refunded-text').textContent = `${amount} is on its way back to ${data.card}. It takes 5 to 10 working days.`;
      ref('refunded').hidden = false;
      ref('refund').hidden = true;
      ref('ship').hidden = true;
      record('Refunded', `${amount} to ${data.card}.`, 'rotate-ccw', 'neutral');
      toast({ title: `Order ${data.order.id} refunded`, description: `${amount} returned.` });
    },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const run = button && actions[button.dataset['action']!];
    if (run) void run();
  }, on);

  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}
