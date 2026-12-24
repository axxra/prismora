/**
 * Behaviour of the Traffic page: the period switch, comparing with the period before, filtering the pages by source
 * (from the select or by choosing a slice of the chart), search, export and the loading and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * When you move this state into your own store, delete the matching block here: each block stands alone.
 */
import type { PmProgress } from '../../components/progress';
import type { PmSparkline } from '../../components/sparkline';
import type { PmStat } from '../../components/stat';
import type { PmSwitch } from '../../components/switch';
import type { PmSelect } from '../../components/select';
import type { PmSegmented } from '../../components/segmented';
import type { PmInput } from '../../components/input';
import type { PmChart } from '../../components/chart';
import type { PmDataTable } from '../../components/data-table';
import { toast } from '../../toast';
import { type AnalyticsData, PERIODS, type Period, type PeriodId, SOURCES, loadPeriod } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';
import { isOneOf } from '../../utils/validate';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: AnalyticsData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const value = (name: string) => ref<PmInput | PmSelect | PmSegmented>(name).value ?? '';
  const region = ref('region');
  const table = ref<PmDataTable>('pages');
  let period: PeriodId = data.period;
  let numbers: Period = data.start;
  /** Whose numbers these are: not of the period that was just chosen, as long as it loads. */
  let shown = period;

  /* ---- Top pages: the source and the search narrow the rows ---- */
  const pages = () => {
    const source = value('source') || 'all';
    const words = value('search').toLowerCase().split(/\s+/).filter(Boolean);
    const all = numbers.pages;
    const rows = all.filter((p) => (source === 'all' || p.source === source) && words.every((w) => `${p.title} ${p.page}`.toLowerCase().includes(w)));
    table.rows = rows;
    table.page = 1;
    ref('page-count').textContent = rows.length === all.length ? `${all.length} pages` : `${rows.length} of ${all.length} pages`;
  };
  ref<PmSelect>('source').addEventListener('pm-change', pages, on);
  ref<PmInput>('search').addEventListener('pm-input', pages, on);
  // Choosing a slice of the sources chart sets the same filter; choosing it again clears it.
  ref<PmChart>('sources').addEventListener('pm-select', (e) => {
    const source = SOURCES[e.detail.index];
    if (!source) return;
    ref<PmSelect>('source').value = value('source') === source ? 'all' : source;
    pages();
  }, on);

  /* ---- Period and comparison: every number on the page is the period's ---- */
  const show = () => {
    const p = numbers;
    ref('summary').textContent = p.summary;
    for (const kpi of p.kpis) {
      const card = root.querySelector(`[data-kpi="${kpi.id}"]`);
      const stat = card?.querySelector<PmStat>('pm-stat');
      const spark = card?.querySelector<PmSparkline>('pm-sparkline');
      if (stat) Object.assign(stat, { value: kpi.value, delta: kpi.delta, trend: kpi.trend });
      if (spark) spark.values = kpi.spark;
    }
    const compare = ref<PmSwitch>('compare').checked;
    const visitors = ref<PmChart>('visitors');
    visitors.labels = p.labels;
    visitors.series = compare
      ? [{ name: 'This period', values: p.fresh.map((v, i) => v + (p.returning[i] ?? 0)) }, { name: 'Period before', values: p.previous, tone: 'neutral' }]
      : [{ name: 'New visitors', values: p.fresh }, { name: 'Returning', values: p.returning, tone: 'secondary' }];
    ref<PmChart>('sources').values = p.sources;
    ref<PmChart>('devices').values = p.devices;
    // Funnel and countries: the rows stay, their text and bars change.
    [...ref('funnel').children].forEach((row, i) => {
      const step = p.funnel[i];
      if (!step) return;
      part(row, '.pm-tabular').textContent = step.value;
      part<PmProgress>(row, 'pm-progress').value = step.share;
      part(row, ':scope > .pm-text-xs').textContent = step.note;
    });
    [...ref('countries').children].forEach((row, i) => {
      const country = p.countries[i];
      if (!country) return;
      part(row, '.pm-tabular').textContent = country.visitors;
      part<PmProgress>(row, 'pm-progress').value = country.share;
    });
    pages();
  };
  const load = async () => {
    const asked = period;
    const answer = await request(() => loadPeriod(asked), { region, signal: off.signal });
    if (!answer.ok) return;
    numbers = answer.value;
    shown = asked;
    show();
  };
  ref<PmSegmented>('period').addEventListener('pm-change', () => { const id = value('period'); if (isOneOf(PERIODS, id)) { period = id; void load(); } }, on);
  ref<PmSwitch>('compare').addEventListener('pm-change', show, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void> = {
    export: () => { table.exportCsv(`top-pages-${shown}.csv`); toast({ title: 'Export started', description: `${numbers.label}: the pages in the table as CSV.` }); },
    retry: () => void load(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button && root.contains(button)) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => { off.abort(); stopShell(); };
}
