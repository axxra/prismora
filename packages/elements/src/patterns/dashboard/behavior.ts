/**
 * Behaviour of the Overview dashboard: the period switch, the metric on the chart, tasks, export, refresh and the
 * loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmProgress } from '../../components/progress';
import type { PmSparkline } from '../../components/sparkline';
import type { PmStat } from '../../components/stat';
import type { PmSegmented } from '../../components/segmented';
import type { PmBadge } from '../../components/badge';
import type { PmChart } from '../../components/chart';
import { toast } from '../../toast';
import { downloadCsv } from '../../utils/download';
import { type DashboardData, type PeriodId, loadPeriods } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';
import { isKey, isOneOf } from '../../utils/validate';
import { request } from '../../utils/request';

const METRICS = ['revenue', 'orders'] as const;
type Metric = (typeof METRICS)[number];

export function setup(root: HTMLElement, data: DashboardData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const region = ref('region');
  let periods = data.periods;
  let period: PeriodId = data.period;
  let metric: Metric = 'revenue';

  /* ---- Period and metric: every number on the page comes from periods[period] ---- */
  const show = () => {
    const p = periods[period];
    ref('summary').textContent = p.summary;
    for (const kpi of p.kpis) {
      const card = root.querySelector(`[data-kpi="${kpi.id}"]`);
      const stat = card?.querySelector<PmStat>('pm-stat');
      const spark = card?.querySelector<PmSparkline>('pm-sparkline');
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
    [...ref('products').querySelectorAll<HTMLElement>(':scope > *')].forEach((row, i) => {
      const product = p.products[i];
      row.hidden = !product;
      if (!product) return;
      const [name, revenue] = row.querySelectorAll('.pm-cluster > span');
      if (name) name.textContent = product.name;
      if (revenue) revenue.textContent = product.revenue;
      const bar = row.querySelector<PmProgress>('pm-progress');
      if (bar) Object.assign(bar, { value: product.share, label: `${product.name}: share of revenue` });
      part(row, ':scope > .pm-text-xs').textContent = `${product.category} · ${product.sold}`;
    });
  };
  ref<PmSegmented>('period').addEventListener('pm-change', () => { const id = ref<PmSegmented>('period').value; if (isKey(periods, id)) { period = id; show(); } }, on);
  ref<PmSegmented>('metric').addEventListener('pm-change', () => { const id = ref<PmSegmented>('metric').value; if (isOneOf(METRICS, id)) { metric = id; show(); } }, on);

  /* ---- Refresh and "Try again" ask for the numbers again ---- */
  const refresh = async () => {
    const answer = await request(loadPeriods, { region, signal: off.signal });
    if (!answer.ok) return;
    periods = answer.value;
    show();
    toast({ title: 'Overview updated', tone: 'success' });
  };

  /* ---- Tasks: "done" removes the row and counts down ---- */
  const done = (id: string) => {
    const row = root.querySelector<HTMLElement>(`[data-task="${id}"]`);
    if (!row) return;
    row.hidden = true;
    const left = [...ref('tasks').querySelectorAll<HTMLElement>(':scope > *')].filter((r) => !r.hidden).length;
    const count = ref<PmBadge>('task-count');
    count.textContent = `${left}`;
    count.hidden = left === 0;
    ref('tasks-clear').hidden = left > 0;
    toast({ title: 'Marked as done', tone: 'success' });
  };

  /* ---- Export: the series on the chart as a CSV file ---- */
  const exportCsv = () => {
    const p = periods[period];
    downloadCsv(`overview-${period}.csv`, p.labels.map((label, i) => ({ Period: label, Revenue: p.revenue[i], Orders: p.orders[i] })));
    toast({ title: 'Export started', description: `${p.label}: ${p.labels.length} rows.` });
  };

  /* ---- Buttons ---- */
  const actions: Record<string, (el: HTMLElement) => void> = {
    refresh: () => void refresh(),
    export: exportCsv,
    done: (el) => done(el.dataset['id'] ?? ''),
    longer: () => { ref<PmSegmented>('period').value = '12m'; period = '12m'; region.dataset['state'] = 'ready'; show(); },
  };
  root.addEventListener('click', (e) => {
    const el = closestTarget<HTMLElement>(e, '[data-action]');
    if (el && root.contains(el)) keepFocus(() => actions[el.dataset['action'] ?? '']?.(el));
  }, on);

  return () => { off.abort(); stopShell(); };
}
