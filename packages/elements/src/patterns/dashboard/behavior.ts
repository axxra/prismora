/**
 * Behaviour of the Overview dashboard: the period switch, the metric on the chart, tasks, export, refresh and the
 * loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmChart } from '../../components/chart';
import { toast } from '../../toast';
import type { DashboardData, PeriodId } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Metric = 'revenue' | 'orders';
type Valued = HTMLElement & { value: string };

export function setup(root: HTMLElement, data: DashboardData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const region = ref('region');
  let period: PeriodId = data.period;
  let metric: Metric = 'revenue';
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* ---- Period and metric: every number on the page comes from data.periods[period] ---- */
  const show = () => {
    const p = data.periods[period];
    ref('summary').textContent = p.summary;
    for (const kpi of p.kpis) {
      const card = root.querySelector(`[data-kpi="${kpi.id}"]`);
      const stat = card?.querySelector('pm-stat') as (HTMLElement & { value: string; delta: string; trend: string; description: string }) | null;
      const spark = card?.querySelector('pm-sparkline') as (HTMLElement & { values: number[] }) | null;
      if (stat) Object.assign(stat, { value: kpi.value, delta: kpi.delta, trend: kpi.trend, description: kpi.note });
      if (spark) spark.values = kpi.spark;
    }
    const chart = ref<PmChart>('chart');
    chart.labels = p.labels;
    chart.values = p[metric];
    chart.valuePrefix = metric === 'revenue' ? '$' : '';
    chart.label = metric === 'revenue' ? 'Revenue' : 'Orders';
    ref('chart-title').textContent = chart.label;
    ref('chart-note').textContent = p.label;
    const channels = ref<PmChart>('channels');
    channels.labels = p.channels.labels;
    channels.values = p.channels.values;
    // Top products: the rows stay, their text and bars change.
    [...ref('products').children].forEach((row, i) => {
      const product = p.products[i];
      (row as HTMLElement).hidden = !product;
      if (!product) return;
      const [name, revenue] = row.querySelectorAll('.pm-cluster > span');
      name!.textContent = product.name;
      revenue!.textContent = product.revenue;
      const bar = row.querySelector('pm-progress') as (HTMLElement & { value: number; label: string }) | null;
      if (bar) Object.assign(bar, { value: product.share, label: `${product.name}: share of revenue` });
      row.querySelector(':scope > .pm-text-xs')!.textContent = `${product.category} · ${product.sold}`;
    });
  };
  ref('period').addEventListener('pm-change', () => { period = (ref('period') as Valued).value as PeriodId; show(); }, on);
  ref('metric').addEventListener('pm-change', () => { metric = (ref('metric') as Valued).value as Metric; show(); }, on);

  /* ---- Loading and error states: "Refresh" shows the skeleton, then the numbers again ---- */
  const refresh = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; show(); toast({ title: 'Overview updated', tone: 'success' }); }, 700);
  };

  /* ---- Tasks: "done" removes the row and counts down ---- */
  const done = (id: string) => {
    const row = root.querySelector<HTMLElement>(`[data-task="${id}"]`);
    if (!row) return;
    row.hidden = true;
    const left = [...ref('tasks').children].filter((r) => !(r as HTMLElement).hidden).length;
    const count = ref('task-count');
    count.textContent = `${left}`;
    count.hidden = left === 0;
    ref('tasks-clear').hidden = left > 0;
    toast({ title: 'Marked as done', tone: 'success' });
  };

  /* ---- Export: the series on the chart as a CSV file ---- */
  const exportCsv = () => {
    const p = data.periods[period];
    const lines = ['Period,Revenue,Orders', ...p.labels.map((label, i) => `${label},${p.revenue[i]},${p.orders[i]}`)];
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: `overview-${period}.csv` });
    document.body.append(link);
    link.click();
    link.remove();
    // Kept for a minute: Firefox reads a download's blob after the click returns (late on a busy machine), and a
    // URL revoked before then fails the download with an InvalidStateError.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    toast({ title: 'Export started', description: `${p.label}: ${p.labels.length} rows.` });
  };

  /* ---- Buttons ---- */
  const actions: Record<string, (el: HTMLElement) => void> = {
    refresh,
    export: exportCsv,
    done: (el) => done(el.dataset['id'] ?? ''),
    longer: () => { (ref('period') as Valued).value = '12m'; period = '12m'; region.dataset['state'] = 'ready'; show(); },
  };
  root.addEventListener('click', (e) => {
    const el = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (el && root.contains(el)) actions[el.dataset['action'] ?? '']?.(el);
  }, on);

  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}
