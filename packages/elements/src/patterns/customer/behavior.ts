/**
 * Behaviour of the customer page: editing the details, tags, notes, the order filter, new orders (the statistics
 * follow), export, and archiving with a way back.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import type { PmTabs } from '../../components/tabs';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type CustomerData, type CustomerOrder, stats, statuses } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Valued = HTMLElement & { value: string };

export function setup(root: HTMLElement, data: CustomerData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const tabs = ref<PmTabs>('tabs');
  const table = ref<PmDataTable>('orders');
  let orders: CustomerOrder[] = [...data.orders];
  let name = data.customer.name;
  let noteCount = data.notes.length;

  /* ---- Orders: the status filter narrows the table; statistics, counts and the chart follow the orders ---- */
  const apply = () => {
    const status = (ref('status') as Valued).value || 'all';
    table.rows = orders.filter((o) => status === 'all' || o.status === status);
    table.page = 1;
    ref<PmDataTable>('recent').rows = orders.slice(0, 5);
    for (const stat of stats(orders)) {
      const el = root.querySelector(`[data-stat="${stat.id}"] pm-stat`) as (HTMLElement & { value: string; description: string }) | null;
      if (el) Object.assign(el, { value: stat.value, description: stat.note });
    }
    statuses(orders).forEach((s, i) => {
      const count = ref('status').children[i]?.querySelector('.pm-tabular');
      if (count) count.textContent = s.count;
    });
    ref('orders-tab').setAttribute('count', `${orders.length}`);
    (ref('spend') as HTMLElement & { values: number[] }).values = data.spendLabels.map((_, m) =>
      orders.filter((o) => o.status !== 'Refunded' && o.date.startsWith('2026') && Number(o.date.slice(5, 7)) === m + 1).reduce((n, o) => n + o.total, 0));
  };
  ref('status').addEventListener('pm-change', apply, on);

  /* ---- Tags: remove with the tag's own button, add with the small form ---- */
  const tags = ref('tags');
  tags.addEventListener('pm-remove', (e) => {
    const tag = e.target as HTMLElement;
    tag.remove();
    toast({ title: `Tag "${tag.textContent?.trim()}" removed` });
  }, on);
  ref<HTMLFormElement>('tag-form').addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const input = (e.currentTarget as HTMLFormElement).querySelector('pm-input') as Valued;
    const text = input.value.trim();
    if (!text) return;
    if ([...tags.children].some((t) => t.textContent?.trim().toLowerCase() === text.toLowerCase())) { toast({ title: `"${text}" is already a tag`, tone: 'warning' }); return; }
    const tag = document.createElement('pm-tag');
    tag.setAttribute('removable', '');
    tag.setAttribute('role', 'listitem');
    tag.setAttribute('value', text);
    tag.textContent = text;
    tags.append(tag);
    input.value = '';
  }, on);

  /* ---- Notes: a new note goes to the top of the list ---- */
  ref<HTMLFormElement>('note-form').addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const field = (e.currentTarget as HTMLFormElement).querySelector('pm-textarea') as Valued;
    const text = field.value.trim();
    if (!text) return;
    const note = document.createElement('pm-timeline-item');
    note.setAttribute('heading', data.customer.owner);
    note.setAttribute('time', 'Just now');
    note.setAttribute('icon', 'message-circle');
    note.textContent = text;
    ref('notes').prepend(note);
    field.value = '';
    noteCount += 1;
    ref('notes-tab').setAttribute('count', `${noteCount}`);
    toast({ title: 'Note added', tone: 'success' });
  }, on);

  /* ---- Edit dialog: saved values go to every place marked with data-field ---- */
  const dialog = ref<PmDialog>('edit');
  const form = ref<HTMLFormElement>('edit-form');
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const f = new FormData(form);
    for (const field of ['name', 'company', 'role', 'email', 'phone']) {
      const text = String(f.get(field) ?? '').trim();
      for (const el of root.querySelectorAll<HTMLElement>(`[data-field="${field}"]`)) el.textContent = text;
    }
    name = String(f.get('name') ?? name).trim();
    const email = String(f.get('email') ?? '').trim();
    ref('avatar').setAttribute('name', name);
    root.querySelector<HTMLAnchorElement>('a[data-field="email"]')!.href = `mailto:${email}`;
    (ref('copy-email') as Valued).value = email;
    void dialog.close();
    toast({ title: 'Customer saved', description: `${name}'s details are up to date.`, tone: 'success' });
  }, on);

  /* ---- Buttons ---- */
  const setArchived = (archived: boolean) => {
    ref('archived').hidden = !archived;
    for (const button of root.querySelectorAll<HTMLElement & { disabled: boolean }>('[data-action="new-order"]')) button.disabled = archived;
  };
  const actions: Record<string, () => void | Promise<void>> = {
    edit: () => dialog.show(),
    'cancel-edit': () => void dialog.close(),
    'all-orders': () => tabs.select(1, true),
    'new-order': () => {
      const next = Math.max(...orders.map((o) => Number(o.id.slice(1))), 4862) + 1;
      orders = [{ id: `#${next}`, date: new Date().toISOString().slice(0, 10), status: 'Pending', items: 1, total: 120 }, ...orders];
      apply();
      toast({ title: `Order #${next} created`, description: `For ${name}. It is waiting for payment.`, tone: 'success' });
    },
    export: () => { table.exportCsv(`orders-${name.toLowerCase().replace(/\s+/g, '-')}.csv`); toast({ title: 'Export started', description: `${orders.length} orders as CSV.` }); },
    'copy-link': async () => {
      try { await navigator.clipboard.writeText(location.href); toast({ title: 'Link copied', tone: 'success' }); }
      catch { toast({ title: 'The link could not be copied', description: 'Copy it from the address bar.', tone: 'warning' }); }
    },
    archive: async () => {
      const ok = await confirm({ title: `Archive ${name}?`, description: 'New orders are blocked and the customer is hidden from lists. You can restore them at any time.', confirmLabel: 'Archive', tone: 'danger' });
      if (ok) { setArchived(true); toast({ title: `${name} archived` }); }
    },
    restore: () => { setArchived(false); toast({ title: `${name} restored`, tone: 'success' }); },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const run = button && actions[button.dataset['action']!];
    if (run) void run();
  }, on);

  return () => { off.abort(); stopShell(); };
}
