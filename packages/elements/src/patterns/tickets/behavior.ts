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
import { toast } from '../../toast';
import { type Message, type Ticket, type TicketsData, threadOf } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { formatDate } from '../../utils/format';
import { closestTarget, refs } from '../../utils/dom';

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
  let timer: ReturnType<typeof setTimeout> | undefined;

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
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = rows.length ? 'ready' : 'empty';
    ref('summary').textContent = rows.length === tickets.length ? `${tickets.length} tickets` : `${rows.length} of ${tickets.length} tickets`;
    filters.active = Number(value('status') !== 'all') + Number(value('priority') !== 'all') + Number(mine());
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

  /* ---- Loading and error states: "Refresh" shows the skeleton, then the rows again ---- */
  const refresh = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; apply(); }, 700);
  };

  /* ---- Selection and the bulk bar ---- */
  table.addEventListener('pm-selection-change', () => { bulk.count = table.selected?.size ?? 0; }, on);
  bulk.addEventListener('pm-clear', () => table.clearSelection(), on);
  const update = (ids: string[], change: Partial<Ticket>) => {
    const now = local(new Date());
    tickets = tickets.map((t) => (ids.includes(t.id) ? { ...t, ...change, updated: now } : t));
    apply();
    const shown = open && ids.includes(open.id) ? tickets.find((t) => t.id === open?.id) : undefined;
    if (shown) show(shown);
  };
  const bulkUpdate = (change: Partial<Ticket>, title: string) => {
    const ids = [...table.selected].map(String);
    if (!ids.length) return;
    update(ids, change);
    table.clearSelection();
    bulk.count = 0;
    toast({ title: `${ids.length} ${ids.length === 1 ? 'ticket' : 'tickets'} ${title}`, tone: 'success' });
  };

  /* ---- Detail pane: a row opens the conversation and the ticket's fields ---- */
  const thread = ref<PmChat>('thread');
  const bubble = (m: Message) => Object.assign(document.createElement('pm-chat-message'), { from: m.from, name: m.name, time: m.time, textContent: m.text });
  const show = (t: Ticket) => {
    const changed = open?.id !== t.id;
    open = t;
    ref('detail-subject').textContent = t.subject;
    ref('detail-meta').textContent = `${t.id} · ${t.customer} · ${when(t.updated)}`;
    ref<PmSelect>('detail-status').value = t.status;
    ref<PmSelect>('detail-priority').value = t.priority;
    ref<PmSelect>('detail-assignee').value = t.assignee;
    if (changed) thread.replaceChildren(...(threads[t.id] ?? []).map(bubble));
    ref<PmComposer>('composer').label = `Reply to ${t.customer}`;
    app?.showDetail();
  };
  table.addEventListener('pm-row-click', (e) => show(e.detail.row), on);
  const field = (name: string, key: 'status' | 'priority' | 'assignee') => ref(name).addEventListener('pm-change', () => {
    if (!open) return;
    const v = ref<Field>(name).value;
    if (v && v !== open[key]) update([open.id], { [key]: v });
  }, on);
  field('detail-status', 'status');
  field('detail-priority', 'priority');
  field('detail-assignee', 'assignee');

  /* ---- Reply: the message joins the thread and the ticket waits for the customer ---- */
  ref<PmComposer>('composer').addEventListener('pm-send', (e) => {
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
    refresh,
    clear,
    'assign-me': () => bulkUpdate({ assignee: data.me }, `assigned to you`),
    'close-selected': () => bulkUpdate({ status: 'Closed' }, 'closed'),
    'close-detail': () => app?.hideDetail(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) run();
  }, on);

  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}
