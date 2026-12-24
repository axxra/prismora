/**
 * Behaviour of the customer page: editing the details, tags, notes, the order filter, new orders (the statistics
 * follow), export, and archiving with a way back.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmTextarea } from '../../components/textarea';
import type { PmInput } from '../../components/input';
import type { PmStat } from '../../components/stat';
import type { PmTimeline } from '../../components/timeline';
import type { PmSegmented } from '../../components/segmented';
import type { PmCopyButton } from '../../components/copy-button';
import type { PmChart } from '../../components/chart';
import type { PmAvatar } from '../../components/avatar';
import type { PmAlert } from '../../components/alert';
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import type { PmTab, PmTabs } from '../../components/tabs';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type CustomerData, type CustomerOrder, spendOf, stats, statuses } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, copyText, keepFocus, part, refs } from '../../utils/dom';
import { localDay } from '../../utils/format';

export function setup(root: HTMLElement, data: CustomerData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const tabs = ref<PmTabs>('tabs');
  const table = ref<PmDataTable>('orders');
  let orders: CustomerOrder[] = [...data.orders];
  let name = data.customer.name;
  let noteCount = data.notes.length;

  /* ---- Orders: the status filter narrows the table; statistics, counts and the chart follow the orders ---- */
  const paint = () => {
    const status = ref<PmSegmented>('status').value || 'all';
    table.rows = orders.filter((o) => status === 'all' || o.status === status);
    ref<PmDataTable>('recent').rows = orders.slice(0, 5);
    for (const stat of stats(orders)) {
      const el = root.querySelector<PmStat>(`[data-stat="${stat.id}"] pm-stat`);
      if (el) Object.assign(el, { value: stat.value, description: stat.note });
    }
    statuses(orders).forEach((s, i) => {
      const count = ref<PmSegmented>('status').children[i]?.querySelector('.pm-tabular');
      if (count) count.textContent = s.count;
    });
    ref<PmTab>('orders-tab').setAttribute('count', `${orders.length}`);
    ref<PmChart>('spend').values = spendOf(orders);
  };
  ref<PmSegmented>('status').addEventListener('pm-change', () => { table.page = 1; paint(); }, on);

  /* ---- New order, from a dialog ---- */
  const newOrder = ref<PmDialog>('new-order');
  const newForm = ref<HTMLFormElement>('new-form');
  newForm.addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const f = new FormData(newForm);
    const next = Math.max(0, ...orders.map((o) => Number(o.id.slice(1)))) + 1;
    orders = [{ id: `#${next}`, date: localDay(new Date()), status: 'Pending', items: Number(f.get('items')) || 1, total: Number(f.get('total')) || 0 }, ...orders];
    newForm.reset();
    void newOrder.close();
    paint();
    toast({ title: `Order #${next} created`, description: `For ${name}. It is waiting for payment.`, tone: 'success' });
  }, on);

  /* ---- Tags: remove with the tag's own button, add with the small form ---- */
  const tags = ref('tags');
  tags.addEventListener('pm-remove', (e) => {
    const tag = e.target;
    if (!(tag instanceof HTMLElement)) return;
    keepFocus(() => tag.remove());
    toast({ title: `Tag "${tag.textContent?.trim()}" removed` });
  }, on);
  ref<HTMLFormElement>('tag-form').addEventListener('submit', (e) => {
    e.preventDefault();
    e.stopPropagation();
    const input = part<PmInput>(ref('tag-form'), 'pm-input');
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
    const field = part<PmTextarea>(ref('note-form'), 'pm-textarea');
    const text = field.value.trim();
    if (!text) return;
    const note = document.createElement('pm-timeline-item');
    note.setAttribute('heading', data.customer.owner);
    note.setAttribute('time', 'Just now');
    note.setAttribute('icon', 'message-circle');
    note.textContent = text;
    ref<PmTimeline>('notes').prepend(note);
    field.value = '';
    noteCount += 1;
    ref<PmTab>('notes-tab').setAttribute('count', `${noteCount}`);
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
    ref<PmAvatar>('avatar').setAttribute('name', name);
    part<HTMLAnchorElement>(root, 'a[data-field="email"]').href = `mailto:${email}`;
    ref<PmCopyButton>('copy-email').value = email;
    void dialog.close();
    toast({ title: 'Customer saved', description: `${name}'s details are up to date.`, tone: 'success' });
  }, on);

  /* ---- Buttons ---- */
  const setArchived = (archived: boolean) => {
    ref<PmAlert>('archived').hidden = !archived;
    for (const button of root.querySelectorAll<HTMLElement & { disabled: boolean }>('[data-action="new-order"]')) button.disabled = archived;
  };
  const actions: Record<string, () => void | Promise<void>> = {
    edit: () => dialog.show(),
    'cancel-edit': () => void dialog.close(),
    'all-orders': () => tabs.select(1, true),
    'new-order': () => newOrder.show(),
    'cancel-new': () => void newOrder.close(),
    export: () => { table.exportCsv(`orders-${name.toLowerCase().replace(/\s+/g, '-')}.csv`); toast({ title: 'Export started', description: `${orders.length} orders as CSV.` }); },
    'copy-link': async () => {
      if (await copyText(location.href)) toast({ title: 'Link copied', tone: 'success' });
      else toast({ title: 'The link could not be copied', description: 'Copy it from the address bar.', tone: 'warning' });
    },
    archive: async () => {
      const ok = await confirm({ title: `Archive ${name}?`, description: 'New orders are blocked and the customer is hidden from lists. You can restore them at any time.', confirmLabel: 'Archive', tone: 'danger' });
      if (ok) { setArchived(true); toast({ title: `${name} archived` }); }
    },
    restore: () => { setArchived(false); toast({ title: `${name} restored`, tone: 'success' }); },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  return () => { off.abort(); stopShell(); };
}
