/**
 * Sample usage of the usage page. Replace `periods` with what your metering API returns for each choice of the
 * period switch, and `quotas` with the limits of the customer's plan: the meters, the warning, the chart and the
 * table are worked out from them by `view`, and the page and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';
import { formatCurrency, formatNumber } from '../../utils/format';

export type PeriodId = 'month' | 'last' | 'quarter';
export type ResourceId = 'requests' | 'storage' | 'runs' | 'seats';

/** One project's use in a period. A type alias, not an interface: table rows must be assignable to a plain record. */
export type ProjectRow = { project: string; owner: string; requests: number; storage: number; runs: number; cost: number };

export interface Period {
  label: string;
  /** Requests per day (or per week for the quarter), for the chart. */
  labels: string[];
  requests: number[];
  /** Use of each resource across the account. */
  used: Record<ResourceId, number>;
  projects: ProjectRow[];
}

/** What the plan includes. `unit` follows the number; `high` is the share from which the page warns. */
export const quotas: Record<ResourceId, { label: string; limit: number; unit: string; icon: string }> = {
  requests: { label: 'API requests', limit: 5_000_000, unit: '', icon: 'zap' },
  storage: { label: 'Storage', limit: 250, unit: ' GB', icon: 'database' },
  runs: { label: 'Automation runs', limit: 20_000, unit: '', icon: 'repeat' },
  seats: { label: 'Seats', limit: 25, unit: '', icon: 'users' },
};
export const RESOURCES = Object.keys(quotas) as ResourceId[];
/** A meter turns amber from this share of its quota, and the page shows a warning. */
export const HIGH = 0.8;

const days = (n: number, from = 1) => Array.from({ length: n }, (_, i) => `${from + i}`);
const series = (n: number, base: number, step: number) => Array.from({ length: n }, (_, i) => Math.round(base + step * i + ((i * 37) % 11) * base * 0.02));

export const periods: Record<PeriodId, Period> = {
  month: {
    label: '1–9 December 2026',
    labels: days(9).map((d) => `${d} Dec`),
    requests: series(9, 128_000, 2_400),
    used: { requests: 1_312_400, storage: 214, runs: 6_120, seats: 18 },
    projects: [
      { project: 'Storefront', owner: 'Ada Lovelace', requests: 612_300, storage: 96, runs: 1_840, cost: 0 },
      { project: 'Mobile app', owner: 'Grace Hopper', requests: 402_100, storage: 58, runs: 2_210, cost: 0 },
      { project: 'Data warehouse sync', owner: 'Alan Turing', requests: 188_000, storage: 44, runs: 1_460, cost: 0 },
      { project: 'Internal tools', owner: 'Katherine Johnson', requests: 110_000, storage: 16, runs: 610, cost: 0 },
    ],
  },
  last: {
    label: 'November 2026',
    labels: days(30).map((d) => `${d} Nov`),
    requests: series(30, 104_000, 1_100),
    used: { requests: 3_621_800, storage: 198, runs: 17_400, seats: 17 },
    projects: [
      { project: 'Storefront', owner: 'Ada Lovelace', requests: 1_702_000, storage: 90, runs: 5_120, cost: 0 },
      { project: 'Mobile app', owner: 'Grace Hopper', requests: 1_130_800, storage: 52, runs: 6_900, cost: 0 },
      { project: 'Data warehouse sync', owner: 'Alan Turing', requests: 512_000, storage: 41, runs: 3_880, cost: 0 },
      { project: 'Internal tools', owner: 'Katherine Johnson', requests: 277_000, storage: 15, runs: 1_500, cost: 0 },
    ],
  },
  quarter: {
    label: 'September to November 2026',
    labels: days(13).map((d) => `W${35 + Number(d)}`),
    requests: series(13, 640_000, 14_000),
    used: { requests: 10_402_000, storage: 198, runs: 49_800, seats: 17 },
    projects: [
      { project: 'Storefront', owner: 'Ada Lovelace', requests: 4_910_000, storage: 90, runs: 14_300, cost: 0 },
      { project: 'Mobile app', owner: 'Grace Hopper', requests: 3_210_000, storage: 52, runs: 19_700, cost: 0 },
      { project: 'Data warehouse sync', owner: 'Alan Turing', requests: 1_480_000, storage: 41, runs: 11_200, cost: 0 },
      { project: 'Internal tools', owner: 'Katherine Johnson', requests: 802_000, storage: 15, runs: 4_600, cost: 0 },
    ],
  },
};

/** Price of use over the plan, per unit: requests per thousand, storage per GB, runs per hundred. */
const OVERAGE = { requests: 0.4 / 1000, storage: 0.1, runs: 0.5 / 100 };
const months: Record<PeriodId, number> = { month: 1, last: 1, quarter: 3 };

const number = (n: number) => formatNumber(n, { notation: n >= 100_000 ? 'compact' : 'standard', maximumFractionDigits: 1 }, 'en-US');
export const money = (n: number) => formatCurrency(n, 'USD', 'en-US');

/** Everything the page shows for one period: meters, the warning, the chart and the rows with their cost. */
export function view(id: PeriodId) {
  const p = periods[id];
  const meters = RESOURCES.map((key) => {
    const q = quotas[key];
    // Quotas are per month: a quarter has three months of them (seats and storage are not added up).
    const limit = key === 'seats' || key === 'storage' ? q.limit : q.limit * months[id];
    const used = p.used[key];
    const share = used / limit;
    return { key, label: q.label, icon: q.icon, value: Math.round(share * 100), text: `${number(used)}${q.unit} of ${number(limit)}${q.unit}`, high: share >= HIGH };
  });
  const totalShare = (key: keyof typeof OVERAGE) => p.used[key] / Math.max(1, quotas[key].limit * (key === 'storage' ? 1 : months[id]));
  const projects = p.projects.map((row) => {
    const cost = (Object.keys(OVERAGE) as (keyof typeof OVERAGE)[]).reduce((sum, key) => sum + Math.max(0, totalShare(key) - 0.5) * row[key] * OVERAGE[key], 0);
    return { ...row, cost: Math.round(cost * 100) / 100 };
  });
  const warn = meters.filter((m) => m.high);
  return {
    label: p.label,
    labels: p.labels,
    requests: p.requests,
    meters,
    projects,
    warning: warn.length ? `${warn.map((m) => m.label).join(' and ')} ${warn.length === 1 ? 'is' : 'are'} above ${HIGH * 100}% of the plan.` : '',
    estimate: money(projects.reduce((sum, row) => sum + row.cost, 0)),
  };
}

export const projectColumns: DataTableColumn<ProjectRow>[] = [
  { key: 'project', label: 'Project', sortable: true, stack: 'title' },
  { key: 'owner', label: 'Owner', sortable: true },
  { key: 'requests', label: 'Requests', type: 'number', align: 'end', sortable: true },
  { key: 'storage', label: 'Storage', type: 'number', align: 'end', sortable: true, suffix: ' GB' },
  { key: 'runs', label: 'Runs', type: 'number', align: 'end', sortable: true, stack: 'hide' },
  { key: 'cost', label: 'Over the plan', type: 'currency', align: 'end', sortable: true },
];

const start = view('month');

export const data = {
  plan: 'Business',
  period: 'month' as PeriodId,
  periodLabel: start.label,
  meters: start.meters,
  warning: start.warning,
  estimate: start.estimate,
  chartLabels: start.labels,
  chartValues: start.requests,
  projectColumns,
  projects: start.projects,
};
export type UsageData = typeof data;
