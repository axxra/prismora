/**
 * Behaviour of the Support tickets page: search and filters, selection with the bulk bar (assign, close), the detail
 * pane with the conversation and the ticket's fields, replying, and the loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmSwitch } from '../../components/switch';
import type { PmSelect } from '../../components/select';
import type { PmFilterBar } from '../../components/filter-bar';
import type { PmChat, PmComposer } from '../../components/chat';
import type { PmBulkBar } from '../../components/bulk-bar';
import type { PmApp } from '../../components/app';
import type { PmDataTable } from '../../components/data-table';
import type { PmStat } from '../../components/stat';
import { toast } from '../../toast';
import { type Message, type Ticket, type TicketsData, loadTickets, stats, threadOf } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { formatDate } from '../../utils/format';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

type Field = HTMLElement & { value: string };
const clock = () => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date());
const when = (iso: string) => formatDate(iso, 'medium', 'en-US', true);
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function setup(root: HTMLElement, data: TicketsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const table = ref<PmDataTable<Ticket>>('table');
  const region = ref('region');
  const filters = ref<PmFilterBar>('filters');
  const bulk = ref<PmBulkBar>('bulk');
  const app = root.querySelector<PmApp>('pm-app');
  let tickets: Ticket[] = [...data.tickets];
  const threads: Record<string, Message[]> = Object.fromEntries(tickets.map((t) => [t.id, [...threadOf(t)]]));
  let query = '';
  let open: Ticket | undefined;

  /* ---- Filters: search, status, priority and "mine only" narrow the rows ---- */
  const value = (name: string) => ref<Field>(name).value || 'all';
  const mine = () => ref<PmSwitch>('mine').checked;
  const filtered = () => {
    const status = value('status');
    const priority = value('priority');
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    return tickets.filter((t) => (status === 'all' || t.status === status) && (priority === 'all' || t.priority === priority)
      && (!mine() || t.assignee === data.me) && words.every((w) => `${t.id} ${t.subject} ${t.customer} ${t.email}`.toLowerCase().includes(w)));
  };
  const apply = () => {
    const rows = filtered();
    table.rows = rows;
    for (const { id, value } of stats(tickets)) {
      const stat = root.querySelector<PmStat>(`[data-stat="${id}"] pm-stat`);
      if (stat) stat.value = value;
    }
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = rows.length ? 'ready' : 'empty';
    ref('summary').textContent = rows.length === tickets.length ? `${tickets.length} tickets` : `${rows.length} of ${tickets.length} tickets`;
    filters.active = Number(value('status') !== 'all') + Number(value('priority') !== 'all') + Number(mine());
    syncBulk();
  };
  filters.addEventListener('pm-search', (e) => { query = e.detail.value; apply(); }, on);
  for (const name of ['status', 'priority', 'mine']) ref(name).addEventListener('pm-change', apply, on);
  const reset = () => {
    query = '';
    ref<PmSelect>('status').value = 'all';
    ref<PmSelect>('priority').value = 'all';
    ref<PmSwitch>('mine').checked = false;
  };
  filters.addEventListener('pm-clear', () => { reset(); apply(); }, on);
  const clear = () => { filters.value = ''; reset(); apply(); };

  /* ---- Refresh and "Try again" ask for the tickets again ---- */
  const refresh = async () => {
    const answer = await request(loadTickets, { region, signal: off.signal });
    if (!answer.ok) return;
    tickets = answer.value;
    apply();
  };

  /* ---- Selection and the bulk bar: it counts and changes the picked tickets that are in the list ---- */
  const picked = () => (table.rows ?? []).filter((t) => table.selected?.has(t.id)).map((t) => t.id);
  const syncBulk = () => { bulk.count = picked().length; };
  table.addEventListener('pm-selection-change', syncBulk, on);
  // The bar goes away with the selection: the focus goes on to the tickets.
  bulk.addEventListener('pm-clear', () => keepFocus(() => { table.clearSelection(); bulk.blur(); }, () => table), on);
  const update = (ids: string[], change: Partial<Ticket>) => {
    const now = local(new Date());
    tickets = tickets.map((t) => (ids.includes(t.id) ? { ...t, ...change, updated: now } : t));
    apply();
    const shown = open && ids.includes(open.id) ? tickets.find((t) => t.id === open?.id) : undefined;
    if (shown) fill(shown);
  };
  const bulkUpdate = (change: Partial<Ticket>, title: string) => {
    const ids = picked();
    if (!ids.length) return;
    update(ids, change);
    table.clearSelection();
    toast({ title: `${ids.length} ${ids.length === 1 ? 'ticket' : 'tickets'} ${title}`, tone: 'success' });
  };

  /* ---- Detail pane: a row opens the conversation and the ticket's fields ---- */
  const thread = ref<PmChat>('thread');
  const composer = ref<PmComposer>('composer');
  /** The replies that are not sent yet: each waits at its ticket. */
  const drafts = new Map<string, string>();
  const bubble = (m: Message) => Object.assign(document.createElement('pm-chat-message'), { from: m.from, name: m.name, time: m.time, textContent: m.text });
  const fill = (t: Ticket) => {
    const changed = open?.id !== t.id;
    if (open) drafts.set(open.id, composer.value);
    open = t;
    ref('detail-subject').textContent = t.subject;
    ref('detail-meta').textContent = `${t.id} · ${t.customer} · ${when(t.updated)}`;
    ref<PmSelect>('detail-status').value = t.status;
    ref<PmSelect>('detail-priority').value = t.priority;
    ref<PmSelect>('detail-assignee').value = t.assignee;
    composer.label = `Reply to ${t.customer}`;
    if (!changed) return;
    thread.replaceChildren(...(threads[t.id] ?? []).map(bubble));
    composer.value = drafts.get(t.id) ?? '';
  };
  table.addEventListener('pm-row-click', (e) => { fill(e.detail.row); app?.showDetail(); }, on);
  const field = (name: string, key: 'status' | 'priority' | 'assignee') => ref(name).addEventListener('pm-change', () => {
    if (!open) return;
    const v = ref<Field>(name).value;
    if (v && v !== open[key]) update([open.id], { [key]: v });
  }, on);
  field('detail-status', 'status');
  field('detail-priority', 'priority');
  field('detail-assignee', 'assignee');

  /* ---- Reply: the message joins the thread and the ticket waits for the customer ---- */
  composer.addEventListener('pm-send', (e) => {
    const text = e.detail.value.trim();
    if (!open || !text) return;
    const m: Message = { from: 'me', name: data.me, time: clock(), text };
    (threads[open.id] ??= []).push(m);
    thread.append(bubble(m));
    update([open.id], { status: 'Pending', assignee: open.assignee === 'Unassigned' ? data.me : open.assignee });
    toast({ title: 'Reply sent', description: `To ${open.customer}. The ticket waits for their answer.`, tone: 'success' });
  }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void> = {
    refresh: () => void refresh(),
    clear,
    'assign-me': () => bulkUpdate({ assignee: data.me }, `assigned to you`),
    'close-selected': () => bulkUpdate({ status: 'Closed' }, 'closed'),
    'close-detail': () => app?.hideDetail(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  return () => { off.abort(); stopShell(); };
}
