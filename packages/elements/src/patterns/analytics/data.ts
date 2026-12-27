/**
 * Sample data for the Traffic page. Replace `loadPeriod` with a request to your analytics API, and `start` with the
 * period the page opens on. The page and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';
import { formatNumber } from '../../utils/format';

export const PERIODS = ['24h', '7d', '30d'] as const;
export type PeriodId = (typeof PERIODS)[number];
export type Source = 'Search' | 'Direct' | 'Social' | 'Referral';
export const SOURCES: Source[] = ['Search', 'Direct', 'Social', 'Referral'];

export interface Kpi {
  id: 'visitors' | 'signups' | 'bounce' | 'duration';
  label: string;
  value: string;
  delta: string;
  trend: 'up' | 'down' | 'neutral';
  /** A fall is good news (bounce rate). */
  inverse: boolean;
  icon: string;
  spark: number[];
  tone: 'accent' | 'secondary' | 'success' | 'warning';
}
/** A type alias, not an interface: table rows must be assignable to a plain record. */
export type PageRow = { page: string; title: string; source: Source; views: number; visitors: number; time: string; bounce: number };
/** `share`: percent of the step before, which is what the note says. */
export interface FunnelStep { label: string; value: string; share: number; note: string }
export interface Country { name: string; code: string; visitors: string; share: number }
export interface Period {
  label: string;
  summary: string;
  kpis: Kpi[];
  /** Points along the x axis of the visitors chart. */
  labels: string[];
  fresh: number[];
  returning: number[];
  /** The same points one period earlier, for "Compare". */
  previous: number[];
  sources: number[];
  devices: number[];
  pages: PageRow[];
  funnel: FunnelStep[];
  countries: Country[];
}

/** A smooth series from `from` to `to` with a repeatable wobble, so the charts look like real numbers. */
const series = (count: number, from: number, to: number, wobble: number, seed: number): number[] =>
  Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 1 : i / (count - 1);
    const noise = Math.sin((i + 1) * 12.9898 * seed) * 43758.5453;
    return Math.max(0, Math.round(from + (to - from) * t + (noise - Math.floor(noise) - 0.5) * wobble));
  });
const number = (n: number) => formatNumber(Math.round(n), {}, 'en-US');

const PAGES: [page: string, title: string, source: Source, weight: number, time: string, bounce: number][] = [
  ['/pricing', 'Pricing', 'Search', 100, '2m 40s', 31], ['/docs/getting-started', 'Getting started', 'Search', 73, '4m 05s', 22],
  ['/', 'Home', 'Direct', 70, '1m 12s', 44], ['/blog/one-seed-colour', 'One seed colour, a whole theme', 'Social', 34, '3m 30s', 52],
  ['/templates', 'Templates', 'Search', 31, '2m 02s', 36], ['/docs/theming', 'Theming', 'Search', 27, '5m 18s', 19],
  ['/changelog', 'Changelog', 'Direct', 22, '1m 46s', 41], ['/blog/native-on-the-web', 'Native patterns on the web', 'Social', 19, '3m 02s', 55],
  ['/customers/northwind', 'Northwind story', 'Referral', 16, '2m 51s', 38], ['/docs/components/data-table', 'Data table', 'Search', 15, '6m 10s', 17],
  ['/sign-up', 'Sign up', 'Direct', 14, '1m 34s', 27], ['/integrations', 'Integrations', 'Referral', 11, '1m 58s', 47],
  ['/docs/mobile', 'Mobile and native', 'Search', 10, '4m 44s', 24], ['/about', 'About', 'Direct', 7, '1m 05s', 58],
  ['/blog/accessible-by-default', 'Accessible by default', 'Social', 6, '3m 48s', 49], ['/partners', 'Partners', 'Referral', 5, '1m 21s', 51],
];
const COUNTRIES: [name: string, code: string, share: number][] = [['United States', 'US', 34], ['Germany', 'DE', 14], ['India', 'IN', 12], ['United Kingdom', 'GB', 9], ['Brazil', 'BR', 6], ['Japan', 'JP', 5]];

/** One of each number above the charts. */
type Four<T> = [visitors: T, signups: T, bounce: T, duration: T];

function period(o: {
  label: string; summary: string; labels: string[]; visitors: number; delta: Four<string>; trends: Four<Kpi['trend']>;
  signups: number; bounce: string; duration: string; sources: number[]; devices: number[]; seed: number;
}): Period {
  const n = o.labels.length;
  const per = o.visitors / n;
  const fresh = series(n, per * 0.52, per * 0.72, per * 0.16, o.seed);
  const returning = series(n, per * 0.34, per * 0.42, per * 0.1, o.seed + 1.3);
  const kpi = (id: Kpi['id'], value: string, i: 0 | 1 | 2 | 3, spark: number[]): Kpi => ({
    id, value, delta: o.delta[i], trend: o.trends[i], spark,
    label: { visitors: 'Visitors', signups: 'Sign-ups', bounce: 'Bounce rate', duration: 'Avg. visit' }[id],
    icon: { visitors: 'users', signups: 'user-plus', bounce: 'trending-down', duration: 'clock' }[id],
    tone: ({ visitors: 'accent', signups: 'success', bounce: 'warning', duration: 'secondary' } as const)[id],
    inverse: id === 'bounce',
  });
  const trials = Math.round(o.signups * 0.46);
  const paid = Math.round(o.signups * 0.11);
  const step = (label: string, count: number, before: number, name: string): FunnelStep => {
    const share = Math.round((count / before) * 1000) / 10;
    return { label, value: number(count), share, note: `${share.toFixed(1)}% of ${name}` };
  };
  return {
    label: o.label, summary: o.summary, labels: o.labels, fresh, returning,
    previous: series(n, per * 0.8, per * 1.0, per * 0.2, o.seed + 2.7),
    kpis: [
      kpi('visitors', number(o.visitors), 0, fresh.map((v, i) => v + (returning[i] ?? 0))),
      kpi('signups', number(o.signups), 1, series(n, 10, 17, 5, o.seed + 0.4)),
      kpi('bounce', o.bounce, 2, series(n, 44, 38, 5, o.seed + 0.9)),
      kpi('duration', o.duration, 3, series(n, 18, 21, 4, o.seed + 1.9)),
    ],
    sources: o.sources, devices: o.devices,
    pages: PAGES.map(([page, title, source, weight, time, bounce]) => ({ page, title, source, views: Math.round((o.visitors * weight) / 290), visitors: Math.round((o.visitors * weight) / 410), time, bounce })),
    funnel: [
      { label: 'Visited the site', value: number(o.visitors), share: 100, note: 'All visitors' },
      step('Signed up', o.signups, o.visitors, 'visitors'),
      step('Started a trial', trials, o.signups, 'sign-ups'),
      step('Became a customer', paid, trials, 'trials'),
    ],
    countries: COUNTRIES.map(([name, code, share]) => ({ name, code, share, visitors: number((o.visitors * share) / 100) })),
  };
}

export const periods: Record<PeriodId, Period> = {
  '24h': period({
    label: 'Last 24 hours', summary: 'A normal weekday: the morning peak came from search.', labels: ['00', '02', '04', '06', '08', '10', '12', '14', '16', '18', '20', '22'],
    visitors: 3612, signups: 148, bounce: '39.1%', duration: '3m 04s', delta: ['+3.1%', '+1.4%', '+0.7 pt', '−1.2%'], trends: ['up', 'up', 'up', 'down'],
    sources: [1700, 980, 560, 372], devices: [2010, 1370, 232], seed: 1.9,
  }),
  '7d': period({
    label: 'Last 7 days', summary: 'Visits are up 9.2% on the week before, and people stay longer.', labels: ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'],
    visitors: 24812, signups: 1046, bounce: '38.4%', duration: '3m 12s', delta: ['+9.2%', '+4.1%', '−2.3 pt', '+2.8%'], trends: ['up', 'up', 'down', 'up'],
    sources: [11410, 6950, 3970, 2482], devices: [13800, 9400, 1612], seed: 1.2,
  }),
  '30d': period({
    label: 'Last 30 days', summary: 'The launch post brought the busiest month so far.', labels: Array.from({ length: 15 }, (_, i) => { const day = 5 + i * 2; return day <= 30 ? `Nov ${day}` : `Dec ${day - 30}`; }),
    visitors: 104390, signups: 4218, bounce: '40.2%', duration: '2m 58s', delta: ['+21.6%', '+12.9%', '+1.1 pt', '−3.4%'], trends: ['up', 'up', 'up', 'down'],
    sources: [44890, 27140, 21920, 10440], devices: [58900, 38700, 6790], seed: 2.6,
  }),
};

/** The numbers of one choice of the period switch, after a moment. In your app ask your API, and throw when no answer comes: the page says so and offers another try. */
export function loadPeriod(id: PeriodId): Promise<Period> {
  return new Promise((resolve) => setTimeout(() => resolve(periods[id]), 500));
}

export const pageColumns: DataTableColumn<PageRow>[] = [
  { key: 'title', label: 'Page', sortable: true, stack: 'title' },
  { key: 'page', label: 'Address' },
  { key: 'source', label: 'Top source', type: 'badge', tones: { Search: 'accent', Direct: 'neutral', Social: 'secondary', Referral: 'info' } },
  { key: 'views', label: 'Views', type: 'number', align: 'end', sortable: true },
  { key: 'visitors', label: 'Visitors', type: 'number', align: 'end', sortable: true, stack: 'hide' },
  { key: 'time', label: 'Avg. time', align: 'end', stack: 'hide' },
];

const start = periods['7d'];

/** The choice the page opens with. */
const opening: { period: PeriodId } = { period: '7d' };

/** What the page renders first: the last 7 days. */
export const data = {
  ...opening,
  start,
  periodOptions: [{ value: '24h', label: '24 hours' }, { value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }],
  summary: start.summary,
  kpis: start.kpis,
  labels: start.labels,
  visitorSeries: [{ name: 'New visitors', values: start.fresh }, { name: 'Returning', values: start.returning, tone: 'secondary' as const }],
  sourceLabels: SOURCES,
  sourceOptions: [{ value: 'all', label: 'All sources' }, ...SOURCES.map((s) => ({ value: s, label: s }))],
  sources: start.sources,
  deviceLabels: ['Phone', 'Desktop', 'Tablet'],
  devices: start.devices,
  pages: start.pages,
  /** Line above the pages; the page updates it as filters change. */
  pageCount: `${start.pages.length} pages`,
  pageColumns,
  funnel: start.funnel,
  countries: start.countries,
};
export type AnalyticsData = typeof data;
