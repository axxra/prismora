/**
 * Behaviour of the Support tickets page: search and filters, selection with the bulk bar (assign, close), the detail
 * pane with the conversation and the ticket's fields, replying, and the loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmApp } from '../../components/app';
import type { PmDataTable } from '../../components/data-table';
import { toast } from '../../toast';
import { type Message, type Ticket, type TicketsData, threadOf } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Field = HTMLElement & { value: string };
const clock = () => new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit' }).format(new Date());
const when = (iso: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeStyle: 'short' }).format(new Date(iso));
const local = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60_000).toISOString().slice(0, 16);

export function setup(root: HTMLElement, data: TicketsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const table = ref<PmDataTable>('table');
  const region = ref('region');
  const filters = ref<Field & { active: number }>('filters');
  const bulk = ref<HTMLElement & { count: number }>('bulk');
  const app = root.querySelector<PmApp>('pm-app');
  let tickets: Ticket[] = [...data.tickets];
  const threads: Record<string, Message[]> = Object.fromEntries(tickets.map((t) => [t.id, [...threadOf(t)]]));
  let query = '';
  let open: Ticket | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* ---- Filters: search, status, priority and "mine only" narrow the rows ---- */
  const value = (name: string) => ref<Field>(name).value || 'all';
  const mine = () => (ref('mine') as HTMLElement & { checked: boolean }).checked;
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
  filters.addEventListener('pm-search', (e) => { query = (e as CustomEvent<{ value: string }>).detail.value; apply(); }, on);
  for (const name of ['status', 'priority', 'mine']) ref(name).addEventListener('pm-change', apply, on);
  const reset = () => {
    query = '';
    ref<Field>('status').value = 'all';
    ref<Field>('priority').value = 'all';
    (ref('mine') as HTMLElement & { checked: boolean }).checked = false;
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
    if (open && ids.includes(open.id)) show(tickets.find((t) => t.id === open!.id)!);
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
  const thread = ref('thread');
  const bubble = (m: Message) => Object.assign(document.createElement('pm-chat-message'), { from: m.from, name: m.name, time: m.time, textContent: m.text });
  const show = (t: Ticket) => {
    const changed = open?.id !== t.id;
    open = t;
    ref('detail-subject').textContent = t.subject;
    ref('detail-meta').textContent = `${t.id} · ${t.customer} · ${when(t.updated)}`;
    ref<Field>('detail-status').value = t.status;
    ref<Field>('detail-priority').value = t.priority;
    ref<Field>('detail-assignee').value = t.assignee;
    if (changed) thread.replaceChildren(...threads[t.id]!.map(bubble));
    (ref('composer') as HTMLElement & { label: string }).label = `Reply to ${t.customer}`;
    app?.showDetail();
  };
  table.addEventListener('pm-row-click', (e) => show((e as CustomEvent<{ row: Ticket }>).detail.row), on);
  const field = (name: string, key: 'status' | 'priority' | 'assignee') => ref(name).addEventListener('pm-change', () => {
    if (!open) return;
    const v = ref<Field>(name).value;
    if (v && v !== open[key]) update([open.id], { [key]: v });
  }, on);
  field('detail-status', 'status');
  field('detail-priority', 'priority');
  field('detail-assignee', 'assignee');

  /* ---- Reply: the message joins the thread and the ticket waits for the customer ---- */
  ref('composer').addEventListener('pm-send', (e) => {
    const text = (e as CustomEvent<{ value: string }>).detail.value.trim();
    if (!open || !text) return;
    const m: Message = { from: 'me', name: data.me, time: clock(), text };
    threads[open.id]!.push(m);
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
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const run = button && actions[button.dataset['action']!];
    if (run) run();
  }, on);

  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}
