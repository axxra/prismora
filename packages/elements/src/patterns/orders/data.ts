/**
 * Sample data for the Orders page. Replace `orders` with rows from your API: the statistics, tabs and filters are
 * worked out from it, and the page and `behavior.ts` read nothing else.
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

export interface Stat { label: string; value: string; delta: string; trend: 'up' | 'down' | 'neutral'; icon: string; note: string; /** A fall is good news (costs, refunds). */ inverse: boolean }

const PEOPLE: [name: string, city: string][] = [
  ['Grace Hopper', 'New York'], ['Alan Turing', 'London'], ['Katherine Johnson', 'Houston'], ['Linus Torvalds', 'Helsinki'],
  ['Margaret Hamilton', 'Boston'], ['Tim Berners-Lee', 'Geneva'], ['Hedy Lamarr', 'Vienna'], ['Dennis Ritchie', 'Berkeley'],
  ['Barbara Liskov', 'Los Angeles'], ['Donald Knuth', 'Milwaukee'], ['Radia Perlman', 'Seattle'], ['Ken Thompson', 'New Orleans'],
  ['Frances Allen', 'Albany'], ['Edsger Dijkstra', 'Rotterdam'], ['Annie Easley', 'Cleveland'], ['John Backus', 'Philadelphia'],
];
const STATUSES: OrderStatus[] = ['Paid', 'Paid', 'Paid', 'Shipped', 'Shipped', 'Pending', 'Paid', 'Refunded', 'Shipped', 'Pending', 'Paid', 'Cancelled'];
/** Where an order can come from. */
export const CHANNELS = ['Web', 'App', 'Store'] as const;
/** The channel of each sample order, in turn. */
const SAMPLE_CHANNELS: readonly Channel[] = ['Web', 'App', 'Web', 'Store', 'Web', 'App'];

/** The same rows every time, newest first. */
function sampleOrders(count: number): Order[] {
  const first = Date.UTC(2026, 11, 2);
  return Array.from({ length: count }, (_, i) => {
    const [customer, city] = PEOPLE[(i * 7) % PEOPLE.length]!;
    return {
      id: `#${4821 - i}`,
      customer,
      email: `${customer.toLowerCase().replace(/[^a-z]+/g, '.')}@example.com`,
      city,
      date: new Date(first - Math.floor(i * 1.3) * 86_400_000).toISOString().slice(0, 10),
      channel: SAMPLE_CHANNELS[(i * 5) % SAMPLE_CHANNELS.length] ?? 'Web',
      status: STATUSES[(i * 5 + 3) % STATUSES.length]!,
      items: 1 + ((i * 3) % 5),
      total: 24 + ((i * 137) % 61) * 9,
    };
  });
}

export const orders: Order[] = sampleOrders(48);

export const money = (n: number, digits = 2) => formatCurrency(n, 'USD', 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const day = (iso: string) => formatDate(iso, 'medium', 'en-US', false, { timeZone: 'UTC' });
const count = (status: OrderStatus) => orders.filter((o) => o.status === status).length;
const revenue = orders.filter((o) => o.status === 'Paid' || o.status === 'Shipped').reduce((sum, o) => sum + o.total, 0);

const columns: DataTableColumn<Order>[] = [
  { key: 'id', label: 'Order', sortable: true },
  { key: 'customer', label: 'Customer', sortable: true, stack: 'title' },
  { key: 'date', label: 'Date', type: 'date', sortable: true },
  { key: 'channel', label: 'Channel', sortable: true, stack: 'hide' },
  { key: 'status', label: 'Status', type: 'badge', sortable: true, tones: { Paid: 'success', Shipped: 'info', Pending: 'warning', Refunded: 'neutral', Cancelled: 'danger' } },
  { key: 'items', label: 'Items', type: 'number', align: 'end', sortable: true, stack: 'hide' },
  { key: 'total', label: 'Total', type: 'currency', align: 'end', sortable: true, aggregate: 'sum' },
];

const stats: Stat[] = [
  { label: 'Orders', value: String(orders.length), delta: '+8.1%', trend: 'up', icon: 'box', note: 'last 60 days', inverse: false },
  { label: 'Revenue', value: money(revenue, 0), delta: '+12.4%', trend: 'up', icon: 'wallet', note: 'paid and shipped', inverse: false },
  { label: 'To fulfil', value: String(count('Pending') + count('Paid')), delta: `${count('Pending')} unpaid`, trend: 'neutral', icon: 'clock', note: 'waiting for you', inverse: false },
  { label: 'Refund rate', value: `${((count('Refunded') / orders.length) * 100).toFixed(1)}%`, delta: '-0.3 pt', trend: 'down', icon: 'rotate-ccw', note: 'of all orders', inverse: true },
];

export const data = {
  orders,
  /** Line above the table; the page updates it as filters change. */
  summary: `${orders.length} orders`,
  columns,
  stats,
  /** Status filter: `all` and one entry per status, with how many orders each has. */
  statuses: [
    { value: 'all', label: 'All', count: orders.length },
    ...(['Pending', 'Paid', 'Shipped', 'Refunded', 'Cancelled'] as const).map((s) => ({ value: s as string, label: s as string, count: count(s) })),
  ],
  channels: [{ value: 'all', label: 'All channels' }, ...CHANNELS.map((c) => ({ value: c, label: c }))],
};

export type OrdersData = typeof data;
