/**
 * Sample data for the Overview dashboard. Replace `periods` with numbers from your API, one entry per choice of the
 * period switch, and `loadPeriods` with the request that brings them again. The page and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';

export type PeriodId = '7d' | '30d' | '12m';

export interface Kpi {
  id: 'revenue' | 'orders' | 'conversion' | 'refunds';
  label: string;
  value: string;
  delta: string;
  trend: 'up' | 'down' | 'neutral';
  /** A fall is good news (refunds, costs). */
  inverse: boolean;
  icon: string;
  note: string;
  /** The small trend line under the number. */
  spark: number[];
  tone: 'accent' | 'secondary' | 'success' | 'warning';
}
export interface Product { name: string; category: string; sold: string; revenue: string; share: number }
export interface Period {
  label: string;
  /** Sentence under the page title. */
  summary: string;
  kpis: Kpi[];
  /** Points along the x axis, with one value per metric. */
  labels: string[];
  revenue: number[];
  orders: number[];
  channels: { labels: string[]; values: number[] };
  products: Product[];
}
/** A type alias, not an interface: table rows must be assignable to a plain record. */
export type RecentOrder = { id: string; customer: string; status: 'Paid' | 'Pending' | 'Shipped' | 'Refunded'; total: number; when: string };
export interface Task { id: string; title: string; note: string; tone: 'danger' | 'warning' | 'info'; icon: string; href: string }
export interface Goal { label: string; value: number; target: string; tone: 'accent' | 'secondary' | 'success' }
export interface Activity { heading: string; text: string; time: string; icon: string; tone: 'success' | 'info' | 'warning' | 'neutral' }

/** A smooth series from `from` to `to` with a repeatable wobble, so the charts look like real numbers. */
const series = (count: number, from: number, to: number, wobble: number, seed: number): number[] =>
  Array.from({ length: count }, (_, i) => {
    const t = count === 1 ? 1 : i / (count - 1);
    const noise = Math.sin((i + 1) * 12.9898 * seed) * 43758.5453;
    return Math.round(from + (to - from) * t + (noise - Math.floor(noise) - 0.5) * wobble);
  });

const kpi = (id: Kpi['id'], value: string, delta: string, trend: Kpi['trend'], note: string, spark: number[]): Kpi => ({
  id, value, delta, trend, note, spark,
  label: { revenue: 'Revenue', orders: 'Orders', conversion: 'Conversion', refunds: 'Refund rate' }[id],
  icon: { revenue: 'wallet', orders: 'box', conversion: 'trending-up', refunds: 'rotate-ccw' }[id],
  tone: ({ revenue: 'accent', orders: 'secondary', conversion: 'success', refunds: 'warning' } as const)[id],
  inverse: id === 'refunds',
});

/** Revenue and orders of each day, of every two days and of each month, up to 2 December 2026. */
const WEEK = { revenue: [1780, 1940, 1670, 1380, 1540, 1650, 1520], orders: [48, 53, 46, 37, 42, 45, 41] };
const MONTH = {
  revenue: [2980, 3220, 2760, 3440, 3050, 3310, 2890, 3420, 3330, 3090, 3460, 3560, 3610, 2920, 3170],
  orders: [78, 85, 73, 91, 81, 88, 77, 90, 88, 82, 91, 96, 99, 79, 86],
};
const YEAR = {
  revenue: [21700, 23600, 25400, 28200, 30100, 32700, 37200, 39700, 41100, 41800, 43000, 48400],
  orders: [590, 640, 690, 760, 820, 890, 990, 1050, 1080, 1098, 1179, 1275],
};

export const periods: Record<PeriodId, Period> = {
  '7d': {
    label: 'Last 7 days',
    summary: 'A steady week: revenue is up 4.2% on the week before.',
    kpis: [
      kpi('revenue', '$11,480', '+4.2%', 'up', 'vs. prior week', WEEK.revenue),
      kpi('orders', '312', '+2.6%', 'up', 'vs. prior week', WEEK.orders),
      kpi('conversion', '3.4%', '−0.1 pt', 'down', 'visits that bought', series(7, 35, 34, 4, 3.7)),
      kpi('refunds', '1.5%', '−0.2 pt', 'down', 'of all orders', series(7, 18, 15, 4, 4.4)),
    ],
    labels: ['Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed'],
    ...WEEK,
    channels: { labels: ['Web', 'App', 'Store'], values: [6420, 3560, 1500] },
    products: [
      { name: 'Aurora desk lamp', category: 'Lighting', sold: '84 sold', revenue: '$3,360', share: 29 },
      { name: 'Field notebook, 3 pack', category: 'Stationery', sold: '132 sold', revenue: '$2,112', share: 18 },
      { name: 'Walnut monitor stand', category: 'Furniture', sold: '21 sold', revenue: '$1,869', share: 16 },
      { name: 'Linen cable sleeve', category: 'Accessories', sold: '97 sold', revenue: '$1,261', share: 11 },
    ],
  },
  '30d': {
    label: 'Last 30 days',
    summary: 'Revenue grew 12.4% on the 30 days before, led by the app.',
    kpis: [
      kpi('revenue', '$48,210', '+12.4%', 'up', 'vs. prior 30 days', MONTH.revenue),
      kpi('orders', '1,284', '+8.1%', 'up', 'vs. prior 30 days', MONTH.orders),
      kpi('conversion', '3.6%', '+0.4 pt', 'up', 'visits that bought', series(15, 31, 37, 4, 3.3)),
      kpi('refunds', '1.8%', '+0.3 pt', 'up', 'of all orders', series(15, 14, 19, 4, 4.9)),
    ],
    labels: Array.from({ length: 15 }, (_, i) => { const day = 3 + i * 2; return day <= 30 ? `Nov ${day}` : `Dec ${day - 30}`; }),
    ...MONTH,
    channels: { labels: ['Web', 'App', 'Store'], values: [24100, 17360, 6750] },
    products: [
      { name: 'Aurora desk lamp', category: 'Lighting', sold: '312 sold', revenue: '$12,480', share: 26 },
      { name: 'Walnut monitor stand', category: 'Furniture', sold: '104 sold', revenue: '$9,256', share: 19 },
      { name: 'Field notebook, 3 pack', category: 'Stationery', sold: '498 sold', revenue: '$7,968', share: 17 },
      { name: 'Merino desk mat', category: 'Accessories', sold: '141 sold', revenue: '$6,204', share: 13 },
    ],
  },
  '12m': {
    label: 'Last 12 months',
    summary: 'The best year so far: revenue more than doubled since January.',
    kpis: [
      kpi('revenue', '$412,900', '+38.0%', 'up', 'vs. prior year', YEAR.revenue),
      kpi('orders', '11,062', '+29.5%', 'up', 'vs. prior year', YEAR.orders),
      kpi('conversion', '3.2%', '+0.6 pt', 'up', 'visits that bought', series(12, 26, 36, 4, 3.9)),
      kpi('refunds', '2.1%', '−0.4 pt', 'down', 'of all orders', series(12, 25, 18, 4, 4.1)),
    ],
    labels: ['Dec', 'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov'],
    ...YEAR,
    channels: { labels: ['Web', 'App', 'Store'], values: [221400, 128600, 62900] },
    products: [
      { name: 'Aurora desk lamp', category: 'Lighting', sold: '2,480 sold', revenue: '$99,200', share: 24 },
      { name: 'Walnut monitor stand', category: 'Furniture', sold: '912 sold', revenue: '$81,168', share: 20 },
      { name: 'Merino desk mat', category: 'Accessories', sold: '1,507 sold', revenue: '$66,308', share: 16 },
      { name: 'Field notebook, 3 pack', category: 'Stationery', sold: '3,904 sold', revenue: '$62,464', share: 15 },
    ],
  },
};

/** The numbers again, after a moment. In your app ask your API, and throw when no answer comes: the page says so and offers another try. */
export function loadPeriods(): Promise<Record<PeriodId, Period>> {
  return new Promise((resolve) => setTimeout(() => resolve(periods), 700));
}

export const recentOrders: RecentOrder[] = [
  { id: '#4862', customer: 'Grace Hopper', status: 'Paid', total: 240, when: '2 min ago' },
  { id: '#4861', customer: 'Alan Turing', status: 'Pending', total: 1980, when: '18 min ago' },
  { id: '#4860', customer: 'Katherine Johnson', status: 'Shipped', total: 1200, when: '1 h ago' },
  { id: '#4859', customer: 'Margaret Hamilton', status: 'Paid', total: 356, when: '3 h ago' },
  { id: '#4858', customer: 'Tim Berners-Lee', status: 'Refunded', total: 49, when: 'Yesterday' },
  { id: '#4857', customer: 'Hedy Lamarr', status: 'Paid', total: 612, when: 'Yesterday' },
  { id: '#4856', customer: 'Dennis Ritchie', status: 'Shipped', total: 178, when: '2 days ago' },
];

export const orderColumns: DataTableColumn<RecentOrder>[] = [
  { key: 'id', label: 'Order', width: '6rem' },
  { key: 'customer', label: 'Customer', stack: 'title' },
  { key: 'status', label: 'Status', type: 'badge', tones: { Paid: 'success', Shipped: 'info', Pending: 'warning', Refunded: 'neutral' } },
  { key: 'when', label: 'Placed' },
  { key: 'total', label: 'Total', type: 'currency', align: 'end' },
];

export const tasks: Task[] = [
  { id: 'payout', title: 'A payout failed', note: 'The bank rejected $2,140 on Dec 2. Check the account details.', tone: 'danger', icon: 'alert-triangle', href: '/billing' },
  { id: 'stock', title: '3 products are almost out of stock', note: 'Aurora desk lamp has 21 left: about two days at the current pace.', tone: 'warning', icon: 'package', href: '/orders' },
  { id: 'reviews', title: '5 reviews wait for a reply', note: 'The oldest is four days old.', tone: 'info', icon: 'message-circle', href: '/inbox' },
];

export const goals: Goal[] = [
  { label: 'Revenue', value: 73, target: '$94.6k of $130k', tone: 'accent' },
  { label: 'New customers', value: 45, target: '270 of 600', tone: 'secondary' },
  { label: 'Replies within 4 hours', value: 93, target: '93% of 95%', tone: 'success' },
];

export const activity: Activity[] = [
  { heading: 'Invoice INV-4862 paid', text: '$240.00 by Visa ending in 4242.', time: '10:15', icon: 'credit-card', tone: 'success' },
  { heading: 'Payout sent', text: '$12,400 to the account ending 0142.', time: '9:41', icon: 'check', tone: 'success' },
  { heading: 'Tim Berners-Lee joined', text: 'Added to the Engineering team by Ada.', time: 'Yesterday', icon: 'user-plus', tone: 'info' },
  { heading: 'Price changed', text: 'Walnut monitor stand: $84 to $89.', time: 'Mon', icon: 'tag', tone: 'neutral' },
];

const start = periods['30d'];

const periodOptions: { value: PeriodId; label: string }[] = [{ value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: '12m', label: '12 months' }];
/** The choice the page opens with. */
const opening: { period: PeriodId } = { period: '30d' };

/** What the page renders first: the 30-day period, with the revenue metric on the chart. */
export const data = {
  periods,
  ...opening,
  periodOptions,
  summary: start.summary,
  kpis: start.kpis,
  labels: start.labels,
  revenue: start.revenue,
  channels: start.channels,
  products: start.products,
  recentOrders,
  orderColumns,
  tasks,
  taskCount: `${tasks.length}`,
  goals,
  activity,
};
export type DashboardData = typeof data;
