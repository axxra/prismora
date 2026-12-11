/**
 * Behaviour of the usage page: the period switch recalculates the meters, the warning, the chart, the estimate and
 * the table; Export downloads the rows as CSV; Refresh shows the loading state, and the error state retries.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`, meters by
 * `data-meter`. In a real app the period switch is a request to your metering API.
 */
import { downloadCsv } from '../../utils/download';
import { type PeriodId, type UsageData, view } from './data';

type Field = HTMLElement & { value: string };

export function setup(root: HTMLElement, data: UsageData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const region = ref('region');
  const period = ref<Field>('period');
  const current = () => (period.value || data.period) as PeriodId;

  const paint = () => {
    const v = view(current());
    ref('period-label').textContent = v.label;
    ref('estimate').textContent = v.estimate;
    for (const m of v.meters) {
      const meter = root.querySelector<HTMLElement & { value: number; valueText: string }>(`[data-meter="${m.key}"]`);
      if (!meter) continue;
      meter.value = m.value;
      meter.valueText = m.text;
    }
    const warning = ref<HTMLElement & { heading: string }>('warning');
    warning.hidden = !v.warning;
    ref('warning-text').textContent = v.warning;
    Object.assign(ref('chart'), { labels: v.labels, values: v.requests });
    ref('chart-note').textContent = current() === 'quarter' ? 'Requests per week' : 'Requests per day';
    Object.assign(ref('table'), { rows: v.projects });
    return v;
  };
  period.addEventListener('pm-change', paint, on);

  /* ---- Loading and error: Refresh shows the skeleton, then the numbers again ---- */
  let timer: ReturnType<typeof setTimeout> | undefined;
  const reload = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; paint(); }, 600);
  };

  const actions: Record<string, () => void> = {
    export: () => {
      const v = view(current());
      downloadCsv(`usage-${current()}.csv`, v.projects);
    },
    refresh: reload,
    retry: reload,
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (button && root.contains(button)) actions[button.dataset['action']!]?.();
  }, on);

  return () => { clearTimeout(timer); off.abort(); };
}
