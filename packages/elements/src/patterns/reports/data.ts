/**
 * Sample numbers of the Reports page, one set per period. Replace `periods` with what your reporting API returns for
 * each choice of the period switch: the page and `behavior.ts` read nothing else.
 */
import type { ChartSeries } from '../../chart/types';
import { formatCurrency, formatNumber } from '../../utils/format';

export type PeriodId = '30d' | '90d' | '12m';

export interface Kpi { id: string; label: string; value: string; delta: string; trend: 'up' | 'down' | 'neutral'; icon: string; note: string; inverse: boolean }

export interface Period {
  label: string;
  summary: string;
  kpis: Kpi[];
  /** Revenue (bars) and gross margin in % (a line on the second axis), per week or month. */
  labels: string[];
  revenue: number[];
  margin: number[];
  /** Visitors at each step from a visit to a payment. */
  funnel: number[];
  /** Orders by weekday (rows) and time of day (columns). */
  heat: number[][];
  /** Share of the period's revenue target reached, in %. */
  target: number;
  /** Revenue by channel, in dollars. */
  channels: number[];
}

export const FUNNEL_STEPS = ['Visited', 'Saw a product', 'Added to cart', 'Checked out', 'Paid'];
export const HOURS = ['0–4', '4–8', '8–12', '12–16', '16–20', '20–24'];
export const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
export const CHANNELS = ['Web', 'App', 'Marketplace', 'Store'];

const money = (n: number) => formatCurrency(n, 'USD', 'en-US', { maximumFractionDigits: 0 });
/** A week of orders by time of day, scaled for the period: the same shape (busy at lunch and in the evening). */
const heat = (scale: number) => [
  [2, 5, 18, 22, 19, 9], [2, 6, 20, 24, 21, 10], [1, 5, 19, 23, 22, 11], [2, 6, 21, 25, 24, 12],
  [3, 5, 17, 21, 26, 18], [5, 3, 9, 16, 22, 20], [4, 2, 7, 14, 19, 15],
].map((row) => row.map((v) => Math.round(v * scale)));

/** A period's figures; `channels` are shares of the revenue in %. */
function period(label: string, summary: string, labels: string[], revenue: number[], margin: number[], visits: number, target: number, scale: number, channels: number[], deltas: [string, string, string, string]): Period {
  const total = revenue.reduce((a, b) => a + b, 0);
  const funnel = [1, 0.46, 0.14, 0.071, 0.052].map((f) => Math.round(visits * f));
  const orders = funnel[4]!;
  const kpis: Kpi[] = [
    { id: 'revenue', label: 'Revenue', value: money(total), delta: deltas[0], trend: 'up', icon: 'wallet', note: label.toLowerCase(), inverse: false },
    { id: 'orders', label: 'Orders', value: formatNumber(orders, {}, 'en-US'), delta: deltas[1], trend: 'up', icon: 'box', note: 'paid', inverse: false },
    { id: 'conversion', label: 'Conversion', value: `${((orders / visits) * 100).toFixed(1)}%`, delta: deltas[2], trend: deltas[2].startsWith('-') ? 'down' : 'up', icon: 'target', note: 'visit to payment', inverse: false },
    { id: 'aov', label: 'Average order', value: money(total / orders), delta: deltas[3], trend: deltas[3].startsWith('-') ? 'down' : 'up', icon: 'shopping-cart', note: 'per paid order', inverse: false },
  ];
  return { label, summary, kpis, labels, revenue, margin, funnel, heat: heat(scale), target, channels: channels.map((share) => Math.round((total * share) / 100)) };
}

export const periods: Record<PeriodId, Period> = {
  '30d': period('Last 30 days', 'Revenue is up 9% on the month before, with the margin steady at about 41%.',
    ['Nov 10', 'Nov 17', 'Nov 24', 'Dec 1', 'Dec 8'], [9_840, 11_200, 14_650, 12_300, 10_980], [40.2, 41.0, 38.6, 41.8, 42.1],
    31_200, 78, 1, [48, 27, 15, 10], ['+9.1%', '+6.4%', '+0.2 pt', '+2.5%']),
  '90d': period('Last 90 days', 'Black Friday made November the strongest month of the quarter.',
    ['Sep', 'Oct', 'Nov', 'Dec'], [36_400, 41_900, 52_300, 23_280], [39.1, 40.4, 37.9, 42.0],
    92_800, 64, 3, [46, 29, 15, 10], ['+14.2%', '+11.8%', '+0.4 pt', '+2.1%']),
  '12m': period('Last 12 months', 'A year of steady growth: revenue doubled from January to November.',
    ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
    [24_100, 25_800, 29_400, 31_200, 33_900, 35_100, 34_200, 33_800, 36_400, 41_900, 52_300, 23_280],
    [36.2, 36.8, 37.5, 38.1, 38.4, 39.0, 39.6, 39.2, 39.1, 40.4, 37.9, 42.0],
    352_000, 91, 12, [44, 30, 16, 10], ['+48.6%', '+39.0%', '+0.6 pt', '+6.9%']),
};

/** The two series of the combo chart: revenue takes the chart's `value-prefix` ("$"), the margin its own "%". */
export const comboSeries = (p: Period): ChartSeries[] => [
  { name: 'Revenue', values: p.revenue, kind: 'bar' },
  { name: 'Gross margin', values: p.margin, kind: 'line', axis: 'secondary', suffix: '%', tone: 'warning' },
];
/** The heat map's rows. */
export const heatSeries = (p: Period): ChartSeries[] => DAYS.map((name, i) => ({ name, values: p.heat[i]! }));

const first = periods['30d'];

export const data = {
  period: '30d' as PeriodId,
  periods,
  periodOptions: [{ value: '30d', label: '30 days' }, { value: '90d', label: '90 days' }, { value: '12m', label: '12 months' }],
  summary: first.summary,
  kpis: first.kpis,
  labels: first.labels,
  combo: comboSeries(first),
  funnelSteps: FUNNEL_STEPS,
  funnel: first.funnel,
  hours: HOURS,
  heat: heatSeries(first),
  target: [first.target],
  /** Text under the gauge's value. */
  targetLabel: ['of the target'],
  channelLabels: CHANNELS,
  channels: first.channels,
};

export type ReportsData = typeof data;
