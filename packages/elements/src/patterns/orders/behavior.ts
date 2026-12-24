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
import type { PmStat } from '../../components/stat';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { CHANNELS, type Order, type OrdersData, day, loadOrders, money, stats, statuses } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';
import { isOneOf } from '../../utils/validate';
import { localDay } from '../../utils/format';
import { request } from '../../utils/request';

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
  /** Shows the orders as they are now: the rows the filters let through, the numbers above them and the counts in the tabs. */
  const paint = () => {
    const rows = filtered();
    table.rows = rows;
    for (const { id, value, delta } of stats(orders)) {
      const stat = root.querySelector<PmStat>(`[data-stat="${id}"] pm-stat`);
      if (stat) Object.assign(stat, { value, delta });
    }
    for (const tab of statuses(orders)) part(root, `[data-count="${tab.value}"]`).textContent = tab.count;
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = rows.length ? 'ready' : 'empty';
    const narrowed = rows.length !== orders.length;
    ref('summary').textContent = narrowed ? `${rows.length} of ${orders.length} orders` : `${orders.length} orders`;
    ref<PmButton>('clear').hidden = !narrowed;
    syncBulk();
  };
  /** A filter changed: from the first page again. */
  const apply = () => { table.page = 1; paint(); };
  for (const name of ['status', 'channel', 'dates']) ref(name).addEventListener('pm-change', apply, on);
  ref<PmInput>('search').addEventListener('pm-input', apply, on);
  const clear = () => {
    for (const [name, v] of [['status', 'all'], ['channel', 'all'], ['dates', ''], ['search', '']] as const) ref<Filter>(name).value = v;
    apply();
  };

  /* ---- Refresh and "Try again" ask for the orders again ---- */
  const refresh = async () => {
    const answer = await request(loadOrders, { region, signal: off.signal });
    if (!answer.ok) return;
    orders = answer.value;
    apply();
  };

  /* ---- Selection and bulk actions: they act on the picked orders that are in the list ---- */
  const selected = () => (table.rows ?? []).filter((o) => table.selected?.has(o.id));
  const syncBulk = () => {
    const none = !selected().length;
    for (const button of root.querySelectorAll<HTMLElement>('[data-bulk]')) button.hidden = none;
  };
  table.addEventListener('pm-selection-change', syncBulk, on);
  const setStatus = (ids: string[], status: Order['status']) => {
    orders = orders.map((o) => (ids.includes(o.id) ? { ...o, status } : o));
    paint();
    const shown = open && ids.includes(open.id) ? orders.find((o) => o.id === open?.id) : undefined;
    if (shown) fill(shown);
  };

  /* ---- Detail pane: a row opens it ---- */
  const fill = (order: Order) => {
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
  };
  table.addEventListener('pm-row-click', (e) => { fill(e.detail.row); app?.showDetail(); }, on);

  /* ---- Create dialog ---- */
  const dialog = ref<PmDialog>('new-order');
  const form = ref<HTMLFormElement>('new-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const f = new FormData(form);
    const customer = String(f.get('customer') ?? '').trim();
    const channel = String(f.get('channel') ?? 'Store');
    const next = Math.max(0, ...orders.map((o) => Number(o.id.slice(1)))) + 1;
    orders = [{
      id: `#${next}`, customer, email: String(f.get('email') ?? ''), city: 'In person', date: localDay(new Date()),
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
    'bulk-paid': () => {
      const picked = selected();
      // Only an order that waits for payment can be paid; the others stay as they are.
      const ids = picked.filter((o) => o.status === 'Pending').map((o) => o.id);
      const others = picked.length - ids.length;
      const kept = `${others} ${others === 1 ? 'order was' : 'orders were'} not waiting for payment.`;
      if (!ids.length) { toast({ title: 'Nothing to mark as paid', description: kept }); return; }
      setStatus(ids, 'Paid');
      table.clearSelection();
      toast({ title: `${ids.length} marked as paid`, tone: 'success', ...(others ? { description: kept } : {}) });
    },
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
    if (run) keepFocus(() => run());
  }, on);

  syncBulk();
  return () => { off.abort(); stopShell(); };
}
