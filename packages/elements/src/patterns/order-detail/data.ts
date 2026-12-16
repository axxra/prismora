/**
 * Sample data for the order page. Replace `order` with the order from your API: the totals, the statistics in the
 * header and the history are worked out from it, and the page and `behavior.ts` read nothing else.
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
  ['LMN-204', 'Desk lamp, brass', 'Warm white', 1, 189],
  ['LMN-118', 'Linen cushion cover', 'Sand, 50 × 50 cm', 2, 34],
  ['LMN-332', 'Ceramic mug', 'Glazed blue', 4, 18],
].map(([sku, name, variant, quantity, price]) => ({ sku: String(sku), name: String(name), variant: String(variant), quantity: Number(quantity), price: Number(price), total: Number(quantity) * Number(price) }));

const subtotal = items.reduce((sum, i) => sum + i.total, 0);
const discount = 25;
const shipping = 12;
const taxRate = 0.08;
const tax = Math.round((subtotal - discount) * taxRate * 100) / 100;
const total = subtotal - discount + shipping + tax;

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

export const data = {
  order: {
    id: '#4821',
    number: 4821,
    placed: 'Placed on 2 December 2026 at 10:14 · Web store',
    payment: 'Paid' as Payment,
    fulfilment: 'Unfulfilled' as Fulfilment,
    invoice: 'INV-2061',
  },
  customer: {
    name: 'Grace Hopper',
    email: 'grace.hopper@example.com',
    phone: '+1 212 555 0142',
    orders: '14 orders since 2023',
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
    { label: 'Subtotal', value: money(subtotal), key: 'subtotal' },
    { label: 'Discount (WINTER25)', value: `−${money(discount)}`, key: 'discount' },
    { label: 'Shipping', value: money(shipping), key: 'shipping' },
    { label: `Tax (${taxRate * 100}%)`, value: money(tax), key: 'tax' },
  ],
  total: money(total),
  /** The amount a full refund returns. */
  refundable: total,
  itemCount: `${items.reduce((n, i) => n + i.quantity, 0)} items`,
  history,
  carriers: [{ value: 'UPS', label: 'UPS' }, { value: 'FedEx', label: 'FedEx' }, { value: 'USPS', label: 'USPS' }, { value: 'DHL', label: 'DHL' }],
};

export type OrderDetailData = typeof data;
