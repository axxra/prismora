/**
 * Behaviour of the Traffic page: the period switch, comparing with the period before, filtering the pages by source
 * (from the select or by choosing a slice of the chart), search, export and the loading and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmChart } from '../../components/chart';
import type { PmDataTable } from '../../components/data-table';
import { toast } from '../../toast';
import { type AnalyticsData, type PeriodId, SOURCES } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Valued = HTMLElement & { value: string };

export function setup(root: HTMLElement, data: AnalyticsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const value = (name: string) => (ref(name) as Valued).value ?? '';
  const region = ref('region');
  const table = ref<PmDataTable>('pages');
  let period: PeriodId = data.period;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* ---- Top pages: the source and the search narrow the rows ---- */
  const pages = () => {
    const source = value('source') || 'all';
    const words = value('search').toLowerCase().split(/\s+/).filter(Boolean);
    const all = data.periods[period].pages;
    const rows = all.filter((p) => (source === 'all' || p.source === source) && words.every((w) => `${p.title} ${p.page}`.toLowerCase().includes(w)));
    table.rows = rows;
    table.page = 1;
    ref('page-count').textContent = rows.length === all.length ? `${all.length} pages` : `${rows.length} of ${all.length} pages`;
  };
  ref('source').addEventListener('pm-change', pages, on);
  ref('search').addEventListener('pm-input', pages, on);
  // Choosing a slice of the sources chart sets the same filter; choosing it again clears it.
  ref('sources').addEventListener('pm-select', (e) => {
    const source = SOURCES[(e as CustomEvent<{ index: number }>).detail.index];
    if (!source) return;
    (ref('source') as Valued).value = value('source') === source ? 'all' : source;
    pages();
  }, on);

  /* ---- Period and comparison: every number on the page comes from data.periods[period] ---- */
  const show = () => {
    const p = data.periods[period];
    ref('summary').textContent = p.summary;
    for (const kpi of p.kpis) {
      const card = root.querySelector(`[data-kpi="${kpi.id}"]`);
      const stat = card?.querySelector('pm-stat') as (HTMLElement & { value: string; delta: string; trend: string }) | null;
      const spark = card?.querySelector('pm-sparkline') as (HTMLElement & { values: number[] }) | null;
      if (stat) Object.assign(stat, { value: kpi.value, delta: kpi.delta, trend: kpi.trend });
      if (spark) spark.values = kpi.spark;
    }
    const compare = (ref('compare') as HTMLElement & { checked: boolean }).checked;
    const visitors = ref<PmChart>('visitors');
    visitors.labels = p.labels;
    visitors.series = compare
      ? [{ name: 'This period', values: p.fresh.map((v, i) => v + p.returning[i]!) }, { name: 'Period before', values: p.previous, tone: 'neutral' }]
      : [{ name: 'New visitors', values: p.fresh }, { name: 'Returning', values: p.returning, tone: 'secondary' }];
    ref<PmChart>('sources').values = p.sources;
    ref<PmChart>('devices').values = p.devices;
    // Funnel and countries: the rows stay, their text and bars change.
    [...ref('funnel').children].forEach((row, i) => {
      const step = p.funnel[i];
      if (!step) return;
      row.querySelector('.pm-tabular')!.textContent = step.value;
      (row.querySelector('pm-progress') as HTMLElement & { value: number }).value = step.share;
      row.querySelector(':scope > .pm-text-xs')!.textContent = step.note;
    });
    [...ref('countries').children].forEach((row, i) => {
      const country = p.countries[i];
      if (!country) return;
      row.querySelector('.pm-tabular')!.textContent = country.visitors;
      (row.querySelector('pm-progress') as HTMLElement & { value: number }).value = country.share;
    });
    pages();
  };
  const load = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; show(); }, 500);
  };
  ref('period').addEventListener('pm-change', () => { period = value('period') as PeriodId; load(); }, on);
  ref('compare').addEventListener('pm-change', show, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void> = {
    export: () => { table.exportCsv(`top-pages-${period}.csv`); toast({ title: 'Export started', description: `${data.periods[period].label}: the pages in the table as CSV.` }); },
    retry: load,
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (button && root.contains(button)) actions[button.dataset['action'] ?? '']?.();
  }, on);

  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}
