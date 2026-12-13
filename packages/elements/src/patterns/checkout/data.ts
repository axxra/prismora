/**
 * Sample order of the checkout page. Replace `lines`, `deliveries` and `countries` with what your store returns,
 * and `pay` with your payment provider: the page and `behavior.ts` read nothing else. Card numbers never belong
 * in your own code: use your provider's fields in a real store.
 */
import { formatCurrency } from '../../utils/format';

export const lines = [
  { id: 'backpack', name: 'Field backpack', variant: 'Violet, 24 L, 1 piece', price: 129, quantity: 1, icon: 'backpack', tone: 'accent' },
  { id: 'pouches', name: 'Travel pouch set', variant: 'Sand, 2 sets', price: 39, quantity: 2, icon: 'package', tone: 'warning' },
];
export const deliveries = [
  { value: 'standard', label: 'Standard', description: 'Arrives in 3 to 5 working days', price: 6 },
  { value: 'express', label: 'Express', description: 'Arrives on the next working day', price: 12 },
  { value: 'collect', label: 'Collect in store', description: 'Ready in 2 hours at 12 Market Street', price: 0 },
];
export const countries = [
  { value: 'GB', label: 'United Kingdom' },
  { value: 'IE', label: 'Ireland' },
  { value: 'FR', label: 'France' },
  { value: 'DE', label: 'Germany' },
  { value: 'IN', label: 'India' },
  { value: 'US', label: 'United States' },
];

export const money = (n: number) => formatCurrency(n, 'USD', 'en-US');
const subtotal = lines.reduce((sum, line) => sum + line.price * line.quantity, 0);

/** What the summary shows for a delivery choice. */
export function totals(delivery: string): { subtotal: string; delivery: string; total: string } {
  const price = deliveries.find((d) => d.value === delivery)?.price ?? 0;
  return { subtotal: money(subtotal), delivery: price ? money(price) : 'Free', total: money(subtotal + price) };
}

/** The demo's payment: it waits a moment and returns an order number. Your provider does this in a real store. */
export function pay(): Promise<{ order: string }> {
  return new Promise((resolve) => setTimeout(() => resolve({ order: 'FN-48213' }), 900));
}

const start = totals('standard');

export const data = {
  lines: lines.map((line) => ({ ...line, total: money(line.price * line.quantity) })),
  items: lines.reduce((sum, line) => sum + line.quantity, 0),
  deliveries: deliveries.map((d) => ({ ...d, description: `${d.description} · ${d.price ? money(d.price) : 'free'}` })),
  choice: 'standard',
  countries,
  country: 'GB',
  subtotal: start.subtotal,
  shipping: start.delivery,
  total: start.total,
};
export type CheckoutData = typeof data;
