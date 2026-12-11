/**
 * Behaviour of the project board: moving cards, filters, the list view, the task pane, adding, finishing and
 * deleting tasks, and the sprint progress.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmApp } from '../../components/app';
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import type { KanbanMove, PmKanban } from '../../components/kanban';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type BoardData, STAGE_LABEL, type Priority, type Stage, rows, task } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Task = BoardData['tasks'][number];
type Valued = HTMLElement & { value: string };
const PRIORITY_TONE: Record<Priority, string> = { High: 'danger', Medium: 'warning', Low: 'neutral' };
const day = (iso: string) => new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso));

export function setup(root: HTMLElement, data: BoardData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const value = (name: string) => (ref(name) as Valued).value ?? '';
  const board = ref<PmKanban>('board');
  const list = ref<PmDataTable>('list');
  const region = ref('region');
  const app = root.querySelector<PmApp>('pm-app');
  let tasks: Task[] = [...data.tasks];
  let open: string | undefined;

  /* ---- Filters: owner, label and search narrow what the board and the list get ---- */
  const filtered = () => {
    const owner = value('owner') || 'all';
    const label = value('label') || 'all';
    const words = value('search').toLowerCase().split(/\s+/).filter(Boolean);
    return tasks.filter((t) =>
      (owner === 'all' || t.assignee === owner) && (label === 'all' || t.label === label)
      && words.every((w) => `${t.id} ${t.title} ${t.assignee} ${t.label}`.toLowerCase().includes(w)));
  };
  const apply = () => {
    const shown = filtered();
    board.items = shown;
    list.rows = rows(shown);
    if (region.dataset['state'] !== 'loading') region.dataset['state'] = shown.length ? 'ready' : 'empty';
    const narrowed = shown.length !== tasks.length;
    ref('summary').textContent = narrowed ? `${shown.length} of ${tasks.length} tasks` : `${tasks.length} tasks`;
    ref('clear').hidden = !narrowed;
    // Sprint progress counts every task, not only the ones the filters show.
    const done = tasks.filter((t) => t.column === 'done');
    const sum = (set: Task[]) => set.reduce((n, t) => n + t.points, 0);
    (ref('progress') as HTMLElement & { value: number }).value = tasks.length ? Math.round((done.length / tasks.length) * 100) : 0;
    ref('progress-text').textContent = `${done.length} of ${tasks.length} tasks done · ${sum(done)} of ${sum(tasks)} points`;
  };
  for (const name of ['owner', 'label']) ref(name).addEventListener('pm-change', apply, on);
  ref('search').addEventListener('pm-input', apply, on);
  const clear = () => {
    for (const [name, v] of [['owner', 'all'], ['label', 'all'], ['search', '']] as const) (ref(name) as Valued).value = v;
    apply();
  };

  /* ---- View: the same tasks as a board or as a sortable list ---- */
  ref('view').addEventListener('pm-change', () => {
    const asList = value('view') === 'list';
    board.hidden = asList;
    list.hidden = !asList;
  }, on);

  /* ---- Moving a card: the board has already placed it; keep the full list in the same order ---- */
  const place = (id: string, column: Stage, shownOrder?: Task[]) => {
    const moved = tasks.find((t) => t.id === id);
    if (!moved) return;
    const next = task({ ...moved, column, done: column === 'done' ? moved.steps.length : moved.done });
    if (shownOrder) {
      // The board only knows the cards it shows: put those back in their new order, the hidden ones stay where they are.
      const order = shownOrder.map((t) => (t.id === id ? next : tasks.find((x) => x.id === t.id)!));
      const shown = new Set(order.map((t) => t.id));
      let i = 0;
      tasks = tasks.map((t) => (shown.has(t.id) ? order[i++]! : t));
    } else {
      tasks = [next, ...tasks.filter((t) => t.id !== id)];
    }
    apply();
    if (open === id) show(id);
  };
  board.addEventListener('pm-move', (e) => {
    const move = (e as CustomEvent<KanbanMove>).detail;
    // In a microtask: after the board has taken the move, and only if no other listener cancelled it.
    queueMicrotask(() => {
      if (e.defaultPrevented) return;
      place(move.id, move.to.column as Stage, move.items as Task[]);
      if (move.from.column !== move.to.column) toast({ title: `${move.id} moved to ${STAGE_LABEL[move.to.column as Stage]}`, tone: move.to.column === 'done' ? 'success' : undefined });
    });
  }, on);

  /* ---- Task pane: a card or a row opens it ---- */
  const show = (id: string) => {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    open = id;
    ref('detail-id').textContent = `${t.id} · ${t.label}`;
    ref('detail-title').textContent = t.title;
    ref('detail-text').textContent = t.text ?? '';
    (ref('detail-stage') as Valued).value = t.column;
    ref('detail-avatar').setAttribute('name', t.assignee);
    ref('detail-owner').textContent = t.assignee;
    ref('detail-priority').textContent = t.priority;
    ref('detail-priority').setAttribute('tone', PRIORITY_TONE[t.priority]);
    ref('detail-label').textContent = t.label;
    ref('detail-due').textContent = day(t.due);
    ref('detail-points').textContent = `${t.points} ${t.points === 1 ? 'point' : 'points'}`;
    ref('finish').hidden = t.column === 'done';
    // Steps: one checkbox each; ticking one updates the bar and the task.
    const steps = ref('detail-steps');
    steps.replaceChildren(...t.steps.map((step, i) => {
      const box = document.createElement('pm-checkbox') as HTMLElement & { checked: boolean; label: string };
      box.label = step;
      box.checked = i < t.done;
      box.setAttribute('size', 'sm');
      return box;
    }));
    const bar = ref('detail-progress') as HTMLElement & { value: number; max: number };
    bar.max = t.steps.length || 1;
    bar.value = t.done;
    app?.showDetail();
  };
  ref('detail-steps').addEventListener('pm-change', () => {
    const ticked = [...ref('detail-steps').children].filter((b) => (b as HTMLElement & { checked: boolean }).checked).length;
    (ref('detail-progress') as HTMLElement & { value: number }).value = ticked;
    tasks = tasks.map((t) => (t.id === open ? { ...t, done: ticked } : t));
  }, on);
  ref('detail-stage').addEventListener('pm-change', () => {
    const stage = value('detail-stage') as Stage;
    const t = tasks.find((x) => x.id === open);
    if (t && t.column !== stage) { place(t.id, stage); toast({ title: `${t.id} moved to ${STAGE_LABEL[stage]}` }); }
  }, on);
  board.addEventListener('pm-select', (e) => show((e as CustomEvent<{ id: string }>).detail.id), on);
  list.addEventListener('pm-row-click', (e) => show((e as CustomEvent<{ row: { id: string } }>).detail.row.id), on);

  /* ---- Add dialog: the + of a column opens it with that stage chosen ---- */
  const dialog = ref<PmDialog>('new-task');
  const form = ref<HTMLFormElement>('new-form');
  board.addEventListener('pm-add', (e) => {
    (ref('new-stage') as Valued).value = (e as CustomEvent<{ column: string }>).detail.column;
    void dialog.show();
  }, on);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const f = new FormData(form);
    const text = (name: string, fallback = '') => String(f.get(name) ?? fallback).trim();
    const number = Math.max(...tasks.map((t) => Number(t.id.split('-')[1]))) + 1;
    const column = text('column', 'backlog') as Stage;
    const added = task({
      id: `WEB-${number}`, column, title: text('title'), text: text('text'), label: text('label', 'Engineering'), assignee: text('assignee', 'Ada Lovelace'),
      priority: text('priority', 'Medium') as Priority, due: new Date(Date.now() + 7 * 864e5).toISOString().slice(0, 10), points: 3, steps: [], done: 0,
    });
    tasks = [added, ...tasks];
    form.reset();
    void dialog.close();
    apply();
    toast({ title: `${added.id} added`, description: `"${added.title}" is in ${STAGE_LABEL[column]}.`, tone: 'success' });
  }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    new: () => { (ref('new-stage') as Valued).value = 'backlog'; void dialog.show(); },
    'cancel-new': () => void dialog.close(),
    clear,
    'close-detail': () => app?.hideDetail(),
    finish: () => { if (open) { const id = open; place(id, 'done'); toast({ title: `${id} is done`, tone: 'success' }); } },
    delete: async () => {
      const t = tasks.find((x) => x.id === open);
      if (!t) return;
      const ok = await confirm({ title: `Delete ${t.id}?`, description: `"${t.title}" and its steps are removed. This cannot be undone.`, confirmLabel: 'Delete', tone: 'danger' });
      if (!ok) return;
      tasks = tasks.filter((x) => x.id !== t.id);
      open = undefined;
      app?.hideDetail();
      apply();
      toast({ title: `${t.id} deleted` });
    },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const run = button && actions[button.dataset['action']!];
    if (run) void run();
  }, on);

  return () => { off.abort(); stopShell(); };
}
