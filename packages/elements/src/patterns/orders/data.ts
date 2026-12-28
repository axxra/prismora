/**
 * Sample data for the Orders page. Replace `orders` with rows from your API and `loadOrders` with the request that brings
 * them again: the statistics, tabs and filters are worked out from them, and the page and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';
import { formatCurrency, formatDate } from '../../utils/format';

export type OrderStatus = 'Paid' | 'Pending' | 'Shipped' | 'Refunded' | 'Cancelled';
export type Channel = (typeof CHANNELS)[number];

/** One order. A type alias, not an interface: table rows must be assignable to a plain record. */
export type Order = {
  id: string;
  customer: string;
  email: string;
  city: string;
  /** ISO date. */
  date: string;
  channel: Channel;
  status: OrderStatus;
  items: number;
  total: number;
};

export interface Stat { id: 'orders' | 'revenue' | 'fulfil' | 'refunds'; label: string; value: string; delta: string; trend: 'up' | 'down' | 'neutral'; icon: string; note: string; /** A fall is good news (costs, refunds). */ inverse: boolean }

/** The newest orders. */
const NEWEST: [customer: string, city: string, date: string, channel: Channel, status: OrderStatus, items: number, total: number][] = [
  ['Grace Hopper', 'New York', '2026-12-02', 'Web', 'Paid', 3, 240],
  ['Alan Turing', 'London', '2026-12-02', 'Web', 'Pending', 26, 1980],
  ['Katherine Johnson', 'Houston', '2026-12-02', 'App', 'Shipped', 4, 1200],
  ['Margaret Hamilton', 'Boston', '2026-12-02', 'Store', 'Paid', 2, 356],
  ['Tim Berners-Lee', 'Geneva', '2026-12-01', 'Web', 'Refunded', 1, 49],
  ['Hedy Lamarr', 'Vienna', '2026-12-01', 'App', 'Paid', 4, 612],
  ['Dennis Ritchie', 'Berkeley', '2026-11-30', 'Web', 'Shipped', 2, 178],
];
type Person = [name: string, city: string];
/** The customers of the older ones, in turn. */
const PEOPLE: [Person, ...Person[]] = [
  ['Alan Turing', 'London'], ['Katherine Johnson', 'Houston'], ['Linus Torvalds', 'Helsinki'],
  ['Margaret Hamilton', 'Boston'], ['Tim Berners-Lee', 'Geneva'], ['Hedy Lamarr', 'Vienna'], ['Dennis Ritchie', 'Berkeley'],
  ['Barbara Liskov', 'Los Angeles'], ['Donald Knuth', 'Milwaukee'], ['Radia Perlman', 'Seattle'], ['Ken Thompson', 'New Orleans'],
  ['Frances Allen', 'Albany'], ['Edsger Dijkstra', 'Rotterdam'], ['Annie Easley', 'Cleveland'], ['John Backus', 'Philadelphia'],
];
const STATUSES: [OrderStatus, ...OrderStatus[]] = ['Paid', 'Paid', 'Paid', 'Shipped', 'Shipped', 'Pending', 'Paid', 'Refunded', 'Shipped', 'Pending', 'Paid', 'Cancelled'];
/** Where an order can come from. */
export const CHANNELS = ['Web', 'App', 'Store'] as const;
/** The channel of each sample order, in turn. */
const SAMPLE_CHANNELS: [Channel, ...Channel[]] = ['Web', 'App', 'Web', 'Store', 'Web', 'App'];

/** An entry of a list, from the start again after the last one. */
const nth = <T,>(list: readonly [T, ...T[]], i: number): T => list[i % list.length] ?? list[0];

/** The same rows every time, newest first. */
function sampleOrders(count: number): Order[] {
  const first = Date.UTC(2026, 10, 30);
  return Array.from({ length: count }, (_, i) => {
    const [name, home] = nth(PEOPLE, i * 7);
    const [customer, city, date, channel, status, items, total] = NEWEST[i] ?? [
      name, home, new Date(first - Math.floor((i - NEWEST.length) / 4) * 86_400_000).toISOString().slice(0, 10),
      nth(SAMPLE_CHANNELS, i * 5), nth(STATUSES, i * 5 + 3), 1 + ((i * 3) % 5), 24 + ((i * 137) % 61) * 9,
    ];
    return { id: `#${4862 - i}`, customer, email: `${customer.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`, city, date, channel, status, items, total };
  });
}

export const orders: Order[] = sampleOrders(48);

/** The orders again, after a moment. In your app ask your API, and throw when no answer comes: the page says so and offers another try. */
export function loadOrders(): Promise<Order[]> {
  return new Promise((resolve) => setTimeout(() => resolve(orders), 700));
}

export const money = (n: number, digits = 2) => formatCurrency(n, 'USD', 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const day = (iso: string) => formatDate(iso, 'medium', 'en-US', false, { timeZone: 'UTC' });
const among = (list: Order[], ...status: OrderStatus[]) => list.filter((o) => status.includes(o.status));

/** The numbers above the list, worked out from it. The change on the weeks before is a sample: it comes from your API. */
export function stats(list: Order[]): Stat[] {
  const pending = among(list, 'Pending').length;
  const revenue = among(list, 'Paid', 'Shipped').reduce((sum, o) => sum + o.total, 0);
  return [
    { id: 'orders', label: 'Orders', value: `${list.length}`, delta: '+8.1%', trend: 'up', icon: 'box', note: 'in this list', inverse: false },
    { id: 'revenue', label: 'Revenue', value: money(revenue, 0), delta: '+12.4%', trend: 'up', icon: 'wallet', note: 'paid and shipped', inverse: false },
    { id: 'fulfil', label: 'To fulfil', value: `${pending + among(list, 'Paid').length}`, delta: `${pending} unpaid`, trend: 'neutral', icon: 'clock', note: 'waiting for you', inverse: false },
    { id: 'refunds', label: 'Refund rate', value: `${((among(list, 'Refunded').length / Math.max(1, list.length)) * 100).toFixed(1)}%`, delta: '+0.3 pt', trend: 'up', icon: 'rotate-ccw', note: 'of this list', inverse: true },
  ];
}

/** The tabs above the table: `all` and one per status, with how many orders each has. */
export const statuses = (list: Order[]) => [
  { value: 'all', label: 'All', count: `${list.length}` },
  ...(['Pending', 'Paid', 'Shipped', 'Refunded', 'Cancelled'] as const).map((s) => ({ value: s, label: s, count: `${among(list, s).length}` })),
];

const columns: DataTableColumn<Order>[] = [
  { key: 'id', label: 'Order', sortable: true },
  { key: 'customer', label: 'Customer', sortable: true, stack: 'title' },
  { key: 'date', label: 'Date', type: 'date', sortable: true },
  { key: 'channel', label: 'Channel', sortable: true, stack: 'hide' },
  { key: 'status', label: 'Status', type: 'badge', sortable: true, tones: { Paid: 'success', Shipped: 'info', Pending: 'warning', Refunded: 'neutral', Cancelled: 'danger' } },
  { key: 'items', label: 'Items', type: 'number', align: 'end', sortable: true, stack: 'hide' },
  { key: 'total', label: 'Total', type: 'currency', align: 'end', sortable: true, aggregate: 'sum' },
];

export const data = {
  orders,
  /** Line above the table; the page updates it as filters change. */
  summary: `${orders.length} orders`,
  columns,
  stats: stats(orders),
  statuses: statuses(orders),
  channels: [{ value: 'all', label: 'All channels' }, ...CHANNELS.map((c) => ({ value: c, label: c }))],
};

export type OrdersData = typeof data;
