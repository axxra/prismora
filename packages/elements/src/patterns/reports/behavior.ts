/**
 * Behaviour of the Reports page: the period switch recalculates every number and chart, Export saves the period's
 * figures as a CSV file, and the loading and empty states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmStat } from '../../components/stat';
import type { PmSegmented } from '../../components/segmented';
import type { PmChart } from '../../components/chart';
import { toast } from '../../toast';
import { downloadCsv } from '../../utils/download';
import { FUNNEL_STEPS, PERIODS, type Period, type PeriodId, type ReportsData, comboSeries, heatSeries, loadPeriod } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { isOneOf } from '../../utils/validate';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: ReportsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const region = ref('region');
  let period: PeriodId = data.period;
  let numbers: Period = data.start;
  /** Whose numbers these are: not of the period that was just chosen, as long as it loads. */
  let shown = period;

  /* ---- Period: every number on the page is the period's ---- */
  const show = () => {
    const p = numbers;
    ref('summary').textContent = p.summary;
    for (const kpi of p.kpis) {
      const stat = root.querySelector<PmStat>(`[data-kpi="${kpi.id}"] pm-stat`);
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
  const load = async () => {
    const asked = period;
    const answer = await request(() => loadPeriod(asked), { region, signal: off.signal });
    if (!answer.ok) return;
    numbers = answer.value;
    shown = asked;
    show();
  };
  ref<PmSegmented>('period').addEventListener('pm-change', () => { const id = ref<PmSegmented>('period').value; if (isOneOf(PERIODS, id)) { period = id; void load(); } }, on);

  /* ---- Export: the period's revenue, margin and funnel as CSV ---- */
  const exportCsv = () => {
    const p = numbers;
    const rows = [
      ...p.labels.map((label, i) => ({ section: 'Revenue', label, value: p.revenue[i], margin: p.margin[i] })),
      ...FUNNEL_STEPS.map((label, i) => ({ section: 'Funnel', label, value: p.funnel[i], margin: '' })),
    ];
    downloadCsv(`reports-${shown}.csv`, rows, [
      { key: 'section', label: 'Section' }, { key: 'label', label: 'Label' }, { key: 'value', label: 'Value' }, { key: 'margin', label: 'Gross margin (%)' },
    ]);
    toast({ title: 'Export started', description: `${p.label}: ${rows.length} rows.` });
  };

  /* ---- Buttons ---- */
  const actions: Record<string, () => void> = {
    export: exportCsv,
    longer: () => { ref<PmSegmented>('period').value = '12m'; period = '12m'; void load(); },
    retry: () => void load(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  return () => { off.abort(); stopShell(); };
}
