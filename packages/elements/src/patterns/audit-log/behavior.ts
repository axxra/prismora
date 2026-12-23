/**
 * Behaviour of the Audit log page: search and filters, the detail pane with the event as JSON, CSV export, and the
 * loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 */
import type { PmDatePicker } from '../../components/date-picker';
import type { PmSegmented } from '../../components/segmented';
import type { PmSelect } from '../../components/select';
import type { PmInput } from '../../components/input';
import type { PmCodeBlock } from '../../components/code-block';
import type { PmBadge } from '../../components/badge';
import type { PmAvatar } from '../../components/avatar';
import type { PmApp } from '../../components/app';
import type { PmDataTable } from '../../components/data-table';
import type { PmFilterBar } from '../../components/filter-bar';
import { toast } from '../../toast';
import { type AuditEntry, type AuditLogData, loadEntries } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { formatDate } from '../../utils/format';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

const when = (iso: string) => formatDate(iso, 'medium', 'en-US', true, { timeZone: 'UTC' });

export function setup(root: HTMLElement, data: AuditLogData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  // The filters: selects, a segmented control, a search field and a date picker, all with a text value.
  type Filter = PmInput | PmSelect | PmSegmented | PmDatePicker;
  const value = (name: string) => ref<Filter>(name).value ?? '';
  const set = (name: string, v: string) => { ref<Filter>(name).value = v; };
  const table = ref<PmDataTable<AuditEntry>>('table');
  const region = ref('region');
  const bar = ref<PmFilterBar>('filters');
  const app = root.querySelector<PmApp>('pm-app');
  let entries: AuditEntry[] = data.entries;
  let open: AuditEntry | undefined;

  /* ---- Filters: the search, who, area, result and dates narrow the rows the table gets ---- */
  const filtered = () => {
    const [actor, area, result] = [value('actor') || 'all', value('area') || 'all', value('result') || 'all'];
    const [from, to] = value('dates').split('/');
    const words = (bar.value ?? '').toLowerCase().split(/\s+/).filter(Boolean);
    return entries.filter((e) =>
      (actor === 'all' || e.actor === actor) && (area === 'all' || e.area === area) && (result === 'all' || e.result === result)
      && (!from || e.time.slice(0, 10) >= from) && (!to || e.time.slice(0, 10) <= to)
      && words.every((w) => `${e.action} ${e.target} ${e.ip} ${e.actor} ${e.email}`.toLowerCase().includes(w)));
  };
  const apply = () => {
    const rows = filtered();
    table.rows = rows;
    table.page = 1;
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = rows.length ? 'ready' : 'empty';
    ref('summary').textContent = rows.length === entries.length ? `${entries.length} events` : `${rows.length} of ${entries.length} events`;
    bar.active = ['actor', 'area', 'result'].filter((n) => (value(n) || 'all') !== 'all').length + (value('dates') ? 1 : 0);
  };
  for (const name of ['actor', 'area', 'result', 'dates']) ref(name).addEventListener('pm-change', apply, on);
  bar.addEventListener('pm-search', apply, on);
  const clear = () => {
    for (const [name, v] of [['actor', 'all'], ['area', 'all'], ['result', 'all'], ['dates', '']] as const) set(name, v);
    bar.value = '';
    apply();
  };
  bar.addEventListener('pm-clear', clear, on);

  /* ---- Refresh and "Try again" ask for the events again ---- */
  const refresh = async () => {
    const answer = await request(loadEntries, { region, signal: off.signal });
    if (!answer.ok) return;
    entries = answer.value;
    apply();
  };

  /* ---- Detail pane: a row opens it, with the event as your API would return it ---- */
  const show = (e: AuditEntry) => {
    open = e;
    ref('detail-action').textContent = e.action;
    ref('detail-time').textContent = `${when(e.time)} UTC`;
    ref<PmBadge>('detail-result').textContent = e.result;
    ref<PmBadge>('detail-result').setAttribute('tone', e.result === 'Failed' ? 'danger' : 'success');
    ref<PmAvatar>('detail-avatar').setAttribute('name', e.actor);
    ref('detail-actor').textContent = e.actor;
    ref('detail-email').textContent = e.email;
    ref('detail-area').textContent = e.area;
    ref('detail-target').textContent = e.target;
    ref('detail-ip').textContent = e.ip;
    ref('detail-location').textContent = e.location;
    ref<PmCodeBlock>('detail-json').code = JSON.stringify({
      id: e.id, action: e.action, occurred_at: e.time, actor: { name: e.actor, email: e.email },
      target: e.target, area: e.area, result: e.result.toLowerCase(), context: { ip: e.ip, location: e.location },
    }, null, 2);
    app?.showDetail();
  };
  table.addEventListener('pm-row-click', (e) => show(e.detail.row), on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void> = {
    export: () => { table.exportCsv('audit-log.csv'); toast({ title: 'Export started', description: `${filtered().length} events as CSV.` }); },
    refresh: () => void refresh(),
    clear,
    'close-detail': () => app?.hideDetail(),
    'same-actor': () => { if (open) { set('actor', open.actor); apply(); app?.hideDetail(); } },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  return () => { off.abort(); stopShell(); };
}
