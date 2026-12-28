/**
 * Sample numbers of the Reports page, one set per period. Replace `loadPeriod` with a request to your reporting API,
 * and `start` with the period the page opens on. The page and `behavior.ts` read nothing else.
 */
import type { ChartSeries } from '../../chart/types';
import { formatCurrency, formatNumber } from '../../utils/format';

export const PERIODS = ['30d', '90d', '12m'] as const;
export type PeriodId = (typeof PERIODS)[number];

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
export const CHANNELS = ['Web', 'App', 'Store'];

const money = (n: number) => formatCurrency(n, 'USD', 'en-US', { maximumFractionDigits: 0 });
/** The period's orders by weekday and time of day: the same shape for each (busy at lunch and in the evening). */
const heat = (orders: number) => [
  [2, 5, 18, 22, 19, 9], [2, 6, 20, 24, 21, 10], [1, 5, 19, 23, 22, 11], [2, 6, 21, 25, 24, 12],
  [3, 5, 17, 21, 26, 18], [5, 3, 9, 16, 22, 20], [4, 2, 7, 14, 19, 15],
].map((row) => row.map((v) => Math.round((v * orders) / 555)));

function period(label: string, summary: string, labels: string[], revenue: number[], margin: number[], visits: number, orders: number, target: number, channels: number[], deltas: [string, string, string, string]): Period {
  const total = revenue.reduce((a, b) => a + b, 0);
  const funnel = [...[1, 0.46, 0.14, 0.055].map((share) => Math.round(visits * share)), orders];
  const kpis: Kpi[] = [
    { id: 'revenue', label: 'Revenue', value: money(total), delta: deltas[0], trend: 'up', icon: 'wallet', note: label.toLowerCase(), inverse: false },
    { id: 'orders', label: 'Orders', value: formatNumber(orders, {}, 'en-US'), delta: deltas[1], trend: 'up', icon: 'box', note: 'paid', inverse: false },
    { id: 'conversion', label: 'Conversion', value: `${((orders / visits) * 100).toFixed(1)}%`, delta: deltas[2], trend: deltas[2].startsWith('-') ? 'down' : 'up', icon: 'target', note: 'visit to payment', inverse: false },
    { id: 'aov', label: 'Average order', value: money(total / orders), delta: deltas[3], trend: deltas[3].startsWith('-') ? 'down' : 'up', icon: 'shopping-cart', note: 'per paid order', inverse: false },
  ];
  return { label, summary, kpis, labels, revenue, margin, funnel, heat: heat(orders), target, channels };
}

export const periods: Record<PeriodId, Period> = {
  '30d': period('Last 30 days', 'Revenue is up 12% on the 30 days before, with a margin of about 39%.',
    ['Nov 3', 'Nov 10', 'Nov 17', 'Nov 24', 'Dec 1'], [10_680, 10_970, 11_570, 11_820, 3_170], [39.9, 40.3, 38.2, 37.6, 42.1],
    35_667, 1_284, 72, [24_100, 17_360, 6_750], ['+12.4%', '+8.1%', '+0.4 pt', '+4.0%']),
  '90d': period('Last 90 days', 'Black Friday made the end of November the strongest weeks of the quarter.',
    ['Sep 1', 'Sep 16', 'Oct 1', 'Oct 16', 'Nov 1', 'Nov 16'], [20_600, 21_200, 21_300, 21_700, 23_100, 25_300], [39.1, 39.6, 40.4, 40.8, 40.1, 37.9],
    101_486, 3_552, 69, [68_400, 46_600, 18_200], ['+14.2%', '+11.8%', '+0.4 pt', '+2.1%']),
  '12m': period('Last 12 months', 'A year of steady growth: revenue doubled from January to November.',
    ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
    [21_700, 23_600, 25_400, 28_200, 30_100, 32_700, 37_200, 39_700, 41_100, 41_800, 43_000, 48_400],
    [36.2, 36.8, 37.5, 38.1, 38.4, 39.0, 39.6, 39.2, 39.1, 39.4, 40.6, 39.0],
    345_688, 11_062, 91, [221_400, 128_600, 62_900], ['+38.0%', '+29.5%', '+0.6 pt', '+6.6%']),
};

/** The numbers of one choice of the period switch, after a moment. In your app ask your API, and throw when no answer comes: the page says so and offers another try. */
export function loadPeriod(id: PeriodId): Promise<Period> {
  return new Promise((resolve) => setTimeout(() => resolve(periods[id]), 400));
}

/** The two series of the combo chart: revenue takes the chart's `value-prefix` ("$"), the margin its own "%". */
export const comboSeries = (p: Period): ChartSeries[] => [
  { name: 'Revenue', values: p.revenue, kind: 'bar' },
  { name: 'Gross margin', values: p.margin, kind: 'line', axis: 'secondary', suffix: '%', tone: 'warning' },
];
/** The heat map's rows. */
export const heatSeries = (p: Period): ChartSeries[] => DAYS.map((name, i) => ({ name, values: p.heat[i] ?? [] }));

const start = periods['30d'];

/** The choice the page opens with. */
const opening: { period: PeriodId } = { period: '30d' };

export const data = {
  ...opening,
  start,
  periodOptions: [{ value: '30d', label: '30 days' }, { value: '90d', label: '90 days' }, { value: '12m', label: '12 months' }],
  summary: start.summary,
  kpis: start.kpis,
  labels: start.labels,
  combo: comboSeries(start),
  funnelSteps: FUNNEL_STEPS,
  funnel: start.funnel,
  hours: HOURS,
  heat: heatSeries(start),
  target: [start.target],
  /** Text under the gauge's value. */
  targetLabel: ['of the target'],
  channelLabels: CHANNELS,
  channels: start.channels,
};

export type ReportsData = typeof data;
