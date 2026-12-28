/**
 * Sample cart of the cart page. Replace `lines`, `deliveries` and `codes` with what your store returns: the
 * totals are worked out by `totals`, and the page and `behavior.ts` read nothing else. They are what the visitor sees
 * while choosing: your server works out what is paid.
 */
import { formatCurrency } from '../../utils/format';

export interface Line { id: string; name: string; variant: string; price: number; quantity: number; max: number; icon: string; tone: string }
export const lines: Line[] = [
  { id: 'backpack', name: 'Field backpack', variant: 'Violet, 24 L', price: 129, quantity: 1, max: 8, icon: 'backpack', tone: 'accent' },
  { id: 'pouches', name: 'Travel pouch set', variant: 'Sand, set of 3', price: 39, quantity: 2, max: 6, icon: 'package', tone: 'warning' },
  { id: 'tag', name: 'Leather luggage tag', variant: 'Teal', price: 14, quantity: 1, max: 4, icon: 'tag', tone: 'info' },
];

const standard = { value: 'standard', label: 'Standard', description: '3 to 5 working days', price: 6 };
export const deliveries = [
  standard,
  { value: 'express', label: 'Express', description: 'Next working day', price: 12 },
  { value: 'collect', label: 'Collect in store', description: 'Ready in 2 hours', price: 0 },
];
/** Standard delivery is free from this amount. */
export const FREE_FROM = 250;
/** Discount codes and the share they take off. Your server checks these in a real store. */
export const codes: Record<string, number> = { WELCOME10: 0.1, WINTER20: 0.2 };

export const money = (n: number) => formatCurrency(n, 'USD', 'en-US');

/** Everything the summary shows, from the lines, the delivery choice and the code. */
export function totals(list: Pick<Line, 'price' | 'quantity'>[], delivery: string, code: string) {
  const subtotal = list.reduce((sum, line) => sum + line.price * line.quantity, 0);
  const discount = Math.round(subtotal * (codes[code] ?? 0) * 100) / 100;
  const after = subtotal - discount;
  const option = deliveries.find((d) => d.value === delivery) ?? standard;
  const shipping = !list.length || (option === standard && after >= FREE_FROM) ? 0 : option.price;
  const items = list.reduce((sum, line) => sum + line.quantity, 0);
  return {
    items,
    itemsText: `${items} ${items === 1 ? 'item' : 'items'}`,
    subtotal: money(subtotal),
    discount: discount ? `−${money(discount)}` : '',
    delivery: shipping ? money(shipping) : 'Free',
    total: money(after + shipping),
    /** Share of the way to free standard delivery, 0 to 100, and what is still missing. */
    progress: Math.min(100, Math.round((after / FREE_FROM) * 100)),
    missing: after >= FREE_FROM ? 'You have free standard delivery.' : `${money(FREE_FROM - after)} more for free standard delivery.`,
  };
}

const start = totals(lines, standard.value, '');

export const data = {
  lines: lines.map((line) => ({ ...line, each: `${money(line.price)} each`, total: money(line.price * line.quantity), value: `${line.quantity}` })),
  deliveries: deliveries.map((d) => ({ ...d, description: `${d.description}, ${d.price ? money(d.price) : 'free'}` })),
  /** The delivery chosen at the start. */
  choice: standard.value,
  ...start,
};
export type CartData = typeof data;
