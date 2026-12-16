/**
 * Behaviour of the Orders page: filters, selection and bulk actions, the detail pane, the create dialog, export
 * and the loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmDatePicker } from '../../components/date-picker';
import type { PmSegmented } from '../../components/segmented';
import type { PmSelect } from '../../components/select';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import type { PmBadge } from '../../components/badge';
import type { PmAvatar } from '../../components/avatar';
import type { PmApp } from '../../components/app';
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { CHANNELS, type Order, type OrdersData, day, money } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, part, refs } from '../../utils/dom';
import { isOneOf } from '../../utils/validate';

const TONES: Record<Order['status'], string> = { Paid: 'success', Shipped: 'info', Pending: 'warning', Refunded: 'neutral', Cancelled: 'danger' };

export function setup(root: HTMLElement, data: OrdersData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  // The filters: selects, a segmented control, a search field and a date picker, all with a text value.
  type Filter = PmInput | PmSelect | PmSegmented | PmDatePicker;
  const value = (name: string) => ref<Filter>(name).value ?? '';
  const table = ref<PmDataTable<Order>>('table');
  const region = ref('region');
  const app = root.querySelector<PmApp>('pm-app');
  let orders: Order[] = [...data.orders];
  let open: Order | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* ---- Filters: status, channel, dates and search narrow the rows the table gets ---- */
  const filtered = () => {
    const status = value('status') || 'all';
    const channel = value('channel') || 'all';
    const [from, to] = value('dates').split('/');
    const words = value('search').toLowerCase().split(/\s+/).filter(Boolean);
    return orders.filter((o) =>
      (status === 'all' || o.status === status) && (channel === 'all' || o.channel === channel)
      && (!from || o.date >= from) && (!to || o.date <= to)
      && words.every((w) => `${o.id} ${o.customer} ${o.city} ${o.email}`.toLowerCase().includes(w)));
  };
  const apply = () => {
    const rows = filtered();
    table.rows = rows;
    table.page = 1;
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = rows.length ? 'ready' : 'empty';
    const narrowed = rows.length !== orders.length;
    ref('summary').textContent = narrowed ? `${rows.length} of ${orders.length} orders` : `${orders.length} orders`;
    ref<PmButton>('clear').hidden = !narrowed;
  };
  for (const name of ['status', 'channel', 'dates']) ref(name).addEventListener('pm-change', apply, on);
  ref<PmInput>('search').addEventListener('pm-input', apply, on);
  const clear = () => {
    for (const [name, v] of [['status', 'all'], ['channel', 'all'], ['dates', ''], ['search', '']] as const) ref<Filter>(name).value = v;
    apply();
  };

  /* ---- Loading and error states: "Refresh" shows the skeleton, then the rows again ---- */
  const refresh = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; apply(); }, 700);
  };

  /* ---- Selection and bulk actions ---- */
  const selected = () => [...table.selected].map(String);
  const syncBulk = () => {
    const none = !table.selected?.size;
    for (const button of root.querySelectorAll<HTMLElement>('[data-bulk]')) button.hidden = none;
  };
  table.addEventListener('pm-selection-change', syncBulk, on);
  const setStatus = (ids: string[], status: Order['status']) => {
    orders = orders.map((o) => (ids.includes(o.id) ? { ...o, status } : o));
    apply();
    const shown = open && ids.includes(open.id) ? orders.find((o) => o.id === open?.id) : undefined;
    if (shown) show(shown);
  };

  /* ---- Detail pane: a row opens it ---- */
  const show = (order: Order) => {
    open = order;
    ref('detail-title').textContent = `Order ${order.id}`;
    ref('detail-meta').textContent = `${day(order.date)} · ${order.channel}`;
    ref<PmBadge>('detail-status').textContent = order.status;
    ref<PmBadge>('detail-status').setAttribute('tone', TONES[order.status]);
    ref<PmAvatar>('detail-avatar').setAttribute('name', order.customer);
    ref('detail-customer').textContent = order.customer;
    ref('detail-email').textContent = order.email;
    ref('detail-items').textContent = `${order.items} ${order.items === 1 ? 'item' : 'items'}`;
    ref('detail-city').textContent = order.city;
    ref('detail-channel').textContent = order.channel;
    ref('detail-total').textContent = money(order.total);
    ref('detail-placed').textContent = `${day(order.date)} by ${order.customer}`;
    ref('detail-payment').textContent = order.status === 'Pending' ? 'Waiting for payment' : order.status === 'Refunded' ? `${money(order.total)} refunded` : order.status === 'Cancelled' ? 'Cancelled before payment' : `${money(order.total)} paid by card`;
    ref('detail-delivery').textContent = order.status === 'Shipped' ? `On its way to ${order.city}` : order.status === 'Paid' ? 'Ready to ship' : 'Nothing to deliver';
    part<HTMLElement>(root, '[data-action="mark-paid"]').hidden = order.status !== 'Pending';
    part<HTMLElement>(root, '[data-action="refund"]').hidden = order.status !== 'Paid' && order.status !== 'Shipped';
    app?.showDetail();
  };
  table.addEventListener('pm-row-click', (e) => show(e.detail.row), on);

  /* ---- Create dialog ---- */
  const dialog = ref<PmDialog>('new-order');
  const form = ref<HTMLFormElement>('new-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const f = new FormData(form);
    const customer = String(f.get('customer') ?? '').trim();
    const channel = String(f.get('channel') ?? 'Store');
    const next = Math.max(...orders.map((o) => Number(o.id.slice(1)))) + 1;
    orders = [{
      id: `#${next}`, customer, email: String(f.get('email') ?? ''), city: 'In person', date: new Date().toISOString().slice(0, 10),
      channel: isOneOf(CHANNELS, channel) ? channel : 'Store', status: 'Pending', items: Number(f.get('items')) || 1, total: Number(f.get('total')) || 0,
    }, ...orders];
    form.reset();
    void dialog.close();
    apply();
    toast({ title: `Order #${next} created`, description: `For ${customer}. It is waiting for payment.`, tone: 'success' });
  }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    export: () => { table.exportCsv('orders.csv'); toast({ title: 'Export started', description: `${filtered().length} orders as CSV.` }); },
    new: () => dialog.show(),
    'cancel-new': () => void dialog.close(),
    refresh,
    clear,
    'bulk-paid': () => { const ids = selected(); setStatus(ids, 'Paid'); table.clearSelection(); toast({ title: `${ids.length} marked as paid`, tone: 'success' }); },
    'bulk-export': () => table.exportCsv('orders-selected.csv', { selectedOnly: true }),
    'close-detail': () => app?.hideDetail(),
    'mark-paid': () => { if (open) { setStatus([open.id], 'Paid'); toast({ title: `Order ${open.id} marked as paid`, tone: 'success' }); } },
    refund: async () => {
      if (!open) return;
      const order = open;
      const ok = await confirm({ title: `Refund order ${order.id}?`, description: `${money(order.total)} goes back to ${order.customer}. This cannot be undone.`, confirmLabel: 'Refund', tone: 'danger' });
      if (!ok) return;
      setStatus([order.id], 'Refunded');
      toast({ title: `Order ${order.id} refunded`, description: `${money(order.total)} returned.` });
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) void run();
  }, on);

  syncBulk();
  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}
