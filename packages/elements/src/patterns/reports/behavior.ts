/**
 * Behaviour of the Reports page: the period switch recalculates every number and chart, Export saves the period's
 * figures as a CSV file, and the loading and empty states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmChart } from '../../components/chart';
import { toast } from '../../toast';
import { downloadCsv } from '../../utils/download';
import { type PeriodId, type ReportsData, FUNNEL_STEPS, comboSeries, heatSeries } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Valued = HTMLElement & { value: string };

export function setup(root: HTMLElement, data: ReportsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const region = ref('region');
  let period: PeriodId = data.period;
  let timer: ReturnType<typeof setTimeout> | undefined;

  /* ---- Period: every number on the page comes from data.periods[period] ---- */
  const show = () => {
    const p = data.periods[period];
    ref('summary').textContent = p.summary;
    for (const kpi of p.kpis) {
      const stat = root.querySelector(`[data-kpi="${kpi.id}"] pm-stat`) as (HTMLElement & { value: string; delta: string; trend: string }) | null;
      if (stat) Object.assign(stat, { value: kpi.value, delta: kpi.delta, trend: kpi.trend });
    }
    const combo = ref<PmChart>('combo');
    combo.labels = p.labels;
    combo.series = comboSeries(p);
    ref<PmChart>('gauge').values = [p.target];
    ref<PmChart>('funnel').values = p.funnel;
    ref<PmChart>('channels').values = p.channels;
    ref<PmChart>('heat').series = heatSeries(p);
  };
  // A short loading state, as a real request would have.
  const load = (next: PeriodId) => {
    period = next;
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; show(); }, 400);
  };
  ref('period').addEventListener('pm-change', () => load((ref<Valued>('period').value || '30d') as PeriodId), on);

  /* ---- Export: the period's revenue, margin and funnel as CSV ---- */
  const exportCsv = () => {
    const p = data.periods[period];
    const rows = [
      ...p.labels.map((label, i) => ({ section: 'Revenue', label, value: p.revenue[i], margin: p.margin[i] })),
      ...FUNNEL_STEPS.map((label, i) => ({ section: 'Funnel', label, value: p.funnel[i], margin: '' })),
    ];
    downloadCsv(`reports-${period}.csv`, rows, [
      { key: 'section', label: 'Section' }, { key: 'label', label: 'Label' }, { key: 'value', label: 'Value' }, { key: 'margin', label: 'Gross margin (%)' },
    ]);
    toast({ title: 'Export started', description: `${p.label}: ${rows.length} rows.` });
  };

  /* ---- Buttons ---- */
  const actions: Record<string, () => void> = {
    export: exportCsv,
    longer: () => { ref<Valued>('period').value = '12m'; period = '12m'; region.dataset['state'] = 'ready'; show(); },
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const run = button && actions[button.dataset['action']!];
    if (run) run();
  }, on);

  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}
