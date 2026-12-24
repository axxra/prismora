/**
 * Behaviour of the usage page: the period switch recalculates the meters, the warning, the chart, the estimate and
 * the table; Export downloads the rows as CSV; Refresh shows the loading state, and the error state retries.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`, meters by
 * `data-meter`. In a real app the period switch is a request to your metering API.
 */
import type { PmSegmented } from '../../components/segmented';
import type { PmDataTable } from '../../components/data-table';
import type { PmChart } from '../../components/chart';
import type { PmAlert } from '../../components/alert';
import { downloadCsv } from '../../utils/download';
import { type PeriodId, type UsageData, loadPeriods, periods as sample, view } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { isKey } from '../../utils/validate';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: UsageData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const region = ref('region');
  let periods = sample;
  const period = ref<PmSegmented>('period');
  const current = (): PeriodId => { const id = period.value || data.period; return isKey(periods, id) ? id : data.period; };

  const paint = () => {
    const v = view(current(), periods);
    ref('period-label').textContent = v.label;
    ref('estimate').textContent = v.estimate;
    for (const m of v.meters) {
      const meter = root.querySelector<HTMLElement & { value: number; valueText: string }>(`[data-meter="${m.key}"]`);
      if (!meter) continue;
      meter.value = m.value;
      meter.valueText = m.text;
    }
    const warning = ref<PmAlert>('warning');
    warning.hidden = !v.warning;
    ref('warning-text').textContent = v.warning;
    Object.assign(ref<PmChart>('chart'), { labels: v.labels, values: v.requests });
    ref('chart-note').textContent = current() === 'quarter' ? 'Requests per week' : 'Requests per day';
    Object.assign(ref<PmDataTable>('table'), { rows: v.projects });
    return v;
  };
  period.addEventListener('pm-change', paint, on);

  /* ---- Refresh and "Try again" ask for the numbers again ---- */
  const reload = async () => {
    const answer = await request(loadPeriods, { region, signal: off.signal });
    if (!answer.ok) return;
    periods = answer.value;
    paint();
  };

  const actions: Record<string, () => void> = {
    export: () => {
      const v = view(current(), periods);
      downloadCsv(`usage-${current()}.csv`, v.projects);
    },
    refresh: () => void reload(),
    retry: () => void reload(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button && root.contains(button)) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => off.abort();
}
