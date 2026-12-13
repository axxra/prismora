/**
 * Sample data for the customer page. Replace `customer`, `orders`, `notes` and `activity` with rows from your API:
 * the statistics, tab counts and filters are worked out from them, and the page and `behavior.ts` read nothing else.
 */
import type { DataTableColumn } from '../../data-table/types';
import { formatCurrency } from '../../utils/format';

export type OrderStatus = 'Paid' | 'Shipped' | 'Pending' | 'Refunded';
/** A type alias, not an interface: table rows must be assignable to a plain record. */
export type CustomerOrder = { id: string; date: string; status: OrderStatus; items: number; total: number };
export interface Note { author: string; text: string; when: string }
export interface Activity { heading: string; text: string; time: string; icon: string; tone: 'success' | 'info' | 'warning' | 'neutral' }
export interface Stat { id: 'value' | 'orders' | 'average' | 'last'; label: string; value: string; note: string; icon: string }

export const customer = {
  name: 'Grace Hopper',
  email: 'grace@northwind.example',
  phone: '+1 212 555 0142',
  company: 'Northwind Traders',
  role: 'Head of Operations',
  city: 'New York, United States',
  since: 'Customer since March 2024',
  plan: 'Business',
  owner: 'Ada Lovelace',
};

const money = (n: number) => formatCurrency(n, 'USD', 'en-US', { maximumFractionDigits: 0 });

const O = (n: number, date: string, status: OrderStatus, items: number, total: number): CustomerOrder => ({ id: `#${n}`, date, status, items, total });
export const orders: CustomerOrder[] = [
  O(4862, '2026-12-02', 'Paid', 3, 240), O(4790, '2026-11-18', 'Shipped', 1, 89), O(4711, '2026-11-03', 'Paid', 6, 1200), O(4655, '2026-10-21', 'Paid', 2, 356),
  O(4590, '2026-10-02', 'Refunded', 1, 49), O(4512, '2026-09-14', 'Paid', 4, 612), O(4467, '2026-08-29', 'Paid', 2, 178), O(4391, '2026-08-04', 'Paid', 5, 940),
  O(4320, '2026-07-12', 'Paid', 1, 64), O(4254, '2026-06-20', 'Paid', 3, 415), O(4188, '2026-05-30', 'Refunded', 2, 130), O(4102, '2026-05-02', 'Paid', 7, 1480),
  O(4037, '2026-04-11', 'Paid', 2, 220), O(3968, '2026-03-19', 'Paid', 1, 95), O(3890, '2026-02-22', 'Paid', 4, 530), O(3811, '2026-01-27', 'Pending', 2, 310),
];

export const orderColumns: DataTableColumn<CustomerOrder>[] = [
  { key: 'id', label: 'Order', sortable: true, stack: 'title' },
  { key: 'date', label: 'Date', type: 'date', sortable: true },
  { key: 'status', label: 'Status', type: 'badge', tones: { Paid: 'success', Shipped: 'info', Pending: 'warning', Refunded: 'neutral' } },
  { key: 'items', label: 'Items', type: 'number', align: 'end', stack: 'hide' },
  { key: 'total', label: 'Total', type: 'currency', align: 'end', sortable: true },
];

/** The four numbers under the name, worked out from the orders (refunds do not count as spend). */
export function stats(list: CustomerOrder[]): Stat[] {
  const paid = list.filter((o) => o.status !== 'Refunded');
  const spent = paid.reduce((n, o) => n + o.total, 0);
  const last = [...list].sort((a, b) => b.date.localeCompare(a.date))[0];
  return [
    { id: 'value', label: 'Lifetime value', value: money(spent), note: `${list.length - paid.length} refunded`, icon: 'wallet' },
    { id: 'orders', label: 'Orders', value: `${list.length}`, note: `${list.filter((o) => o.status === 'Pending').length} waiting for payment`, icon: 'box' },
    { id: 'average', label: 'Average order', value: money(paid.length ? spent / paid.length : 0), note: 'without refunds', icon: 'trending-up' },
    { id: 'last', label: 'Last order', value: last ? new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(last.date)) : 'None', note: last ? `${last.id}, ${money(last.total)}` : '', icon: 'calendar' },
  ];
}

/** Status tabs above the orders table, with how many orders each has. */
export const statuses = (list: CustomerOrder[]) => [
  { value: 'all', label: 'All', count: `${list.length}` },
  ...(['Paid', 'Shipped', 'Pending', 'Refunded'] as const).map((s) => ({ value: s, label: s, count: `${list.filter((o) => o.status === s).length}` })),
];

export const notes: Note[] = [
  { author: 'Ada Lovelace', when: 'Dec 2', text: 'Asked about volume pricing for the spring reorder. Sent the Business tier sheet; follow up next week.' },
  { author: 'Alan Turing', when: 'Nov 18', text: 'Prefers delivery to the Brooklyn warehouse on weekdays before noon.' },
  { author: 'Ada Lovelace', when: 'Oct 3', text: 'Refund for #4590 approved: the lamp arrived with a cracked shade. Replacement shipped the same day.' },
];

export const activity: Activity[] = [
  { heading: 'Order #4862 paid', text: '$240 by card ending 0142.', time: 'Dec 2', icon: 'credit-card', tone: 'success' },
  { heading: 'Opened "Winter catalogue"', text: 'Clicked two products.', time: 'Nov 28', icon: 'mail', tone: 'info' },
  { heading: 'Order #4790 shipped', text: 'Tracking number sent by email.', time: 'Nov 19', icon: 'truck', tone: 'info' },
  { heading: 'Support conversation closed', text: 'Rated 5 of 5.', time: 'Nov 6', icon: 'message-circle', tone: 'neutral' },
  { heading: 'Upgraded to Business', text: 'From Team, billed yearly.', time: 'Oct 14', icon: 'arrow-up', tone: 'success' },
  { heading: 'Order #4590 refunded', text: '$49 returned to the card.', time: 'Oct 3', icon: 'rotate-ccw', tone: 'warning' },
];

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const data = {
  customer,
  orders,
  recent: orders.slice(0, 5),
  orderColumns,
  stats: stats(orders),
  statuses: statuses(orders),
  orderCount: orders.length,
  notes,
  noteCount: notes.length,
  activity,
  tags: ['VIP', 'Wholesale', 'Net 30'],
  spendLabels: MONTHS,
  /** Spend per month of 2026, without refunds. */
  spend: MONTHS.map((_, m) => orders.filter((o) => o.status !== 'Refunded' && Number(o.date.slice(5, 7)) === m + 1).reduce((n, o) => n + o.total, 0)),
};
export type CustomerData = typeof data;
