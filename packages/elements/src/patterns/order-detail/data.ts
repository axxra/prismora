/**
 * Sample data for the order page. Replace `order`, `items`, `totals` and `history` with the order from your API: the page
 * and `behavior.ts` read nothing else. Amounts are shown as they are given: your server works them out.
 */
import type { TableColumn } from '../../table-core';
import { formatCurrency } from '../../utils/format';

export type Fulfilment = 'Unfulfilled' | 'Shipped' | 'Delivered';
export type Payment = 'Paid' | 'Pending' | 'Refunded';

/** One line of the order. A type alias, not an interface: table rows must be assignable to a plain record. */
export type Item = { sku: string; name: string; variant: string; quantity: number; price: number; total: number };

/** One entry of the order's history, newest first. */
export interface HistoryEntry { heading: string; time: string; icon: string; tone: 'success' | 'info' | 'neutral' | 'accent'; text: string }

const items: Item[] = [
  { sku: 'LMN-204', name: 'Desk lamp, brass', variant: 'Warm white', quantity: 1, price: 189, total: 189 },
  { sku: 'LMN-332', name: 'Ceramic mug', variant: 'Glazed blue', quantity: 2, price: 18, total: 36 },
];
const total = 240;

export const money = (n: number) => formatCurrency(n, 'USD', 'en-US');

const columns: TableColumn<Item>[] = [
  { key: 'name', label: 'Item', stack: 'title' },
  { key: 'variant', label: 'Variant' },
  { key: 'sku', label: 'SKU' },
  { key: 'quantity', label: 'Qty', type: 'number', align: 'end' },
  { key: 'price', label: 'Price', type: 'currency', align: 'end' },
  { key: 'total', label: 'Total', type: 'currency', align: 'end' },
];

const history: HistoryEntry[] = [
  { heading: 'Payment received', time: '2 Dec, 10:15', icon: 'credit-card', tone: 'success', text: `${money(total)} by Visa ending in 4242.` },
  { heading: 'Order placed', time: '2 Dec, 10:14', icon: 'shopping-cart', tone: 'neutral', text: 'On the web store, by Grace Hopper.' },
];

/**
 * What "Try again" waits for, after a moment. In your app load the data of this page again (your framework has a way),
 * and throw when no answer comes: the page says so and offers another try.
 */
export function reload(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

const order: { id: string; placed: string; payment: Payment; fulfilment: Fulfilment; invoice: string } = {
  id: '#4862',
  placed: 'Placed on 2 December 2026 at 10:14 · Web store',
  payment: 'Paid',
  fulfilment: 'Unfulfilled',
  invoice: 'INV-4862',
};

export const data = {
  order,
  customer: {
    name: 'Grace Hopper',
    email: 'grace.hopper@example.com',
    phone: '+1 212 555 0142',
    orders: '16 orders since March 2024',
  },
  shipping: {
    name: 'Grace Hopper',
    lines: ['350 Fifth Avenue', 'Floor 21', 'New York, NY 10118', 'United States'],
    method: 'Express, 1 to 2 working days',
  },
  card: 'Visa ending in 4242',
  items,
  columns,
  totals: [
    { label: 'Subtotal', value: money(225) },
    { label: 'Discount (WINTER25)', value: `−${money(25)}` },
    { label: 'Express delivery', value: money(24) },
    { label: 'Tax (8%)', value: money(16) },
  ],
  total: money(total),
  /** The amount a full refund returns. */
  refundable: total,
  itemCount: `${items.reduce((n, i) => n + i.quantity, 0)} items`,
  history,
  carriers: [{ value: 'UPS', label: 'UPS' }, { value: 'FedEx', label: 'FedEx' }, { value: 'USPS', label: 'USPS' }, { value: 'DHL', label: 'DHL' }],
};

export type OrderDetailData = typeof data;
