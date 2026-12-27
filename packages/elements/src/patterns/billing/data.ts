/**
 * Sample subscription of the billing page. Replace `plans`, `subscription`, `card`, `details` and `invoices` with
 * what your payment provider returns: prices and totals are worked out by `cost`, and the page and `behavior.ts`
 * read nothing else. Card numbers never belong in your own code: use your provider's fields in a real app.
 */
import type { DataTableColumn } from '../../data-table/types';
import { formatCurrency } from '../../utils/format';

/** How often a plan is billed. */
export const PERIODS = ['monthly', 'yearly'] as const;
export type Period = (typeof PERIODS)[number];
export interface Plan { value: string; label: string; description: string; monthly: number; yearly: number }

/** Price per seat and month, in US dollars, for each billing period. */
const business: Plan = { value: 'business', label: 'Business', description: 'Single sign-on, roles, audit log', monthly: 39, yearly: 31 };
export const plans: Plan[] = [
  { value: 'starter', label: 'Starter', description: 'Free for up to 5 people', monthly: 0, yearly: 0 },
  { value: 'pro', label: 'Pro', description: 'Unlimited projects, metrics, automations', monthly: 19, yearly: 15 },
  business,
];

export const subscription: { plan: string; period: Period; seats: number; used: number; renews: string } = { plan: business.value, period: 'yearly', seats: 20, used: 19, renews: '1 January 2027' };

export const money = (n: number, digits = 0) => formatCurrency(n, 'USD', 'en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits });

/** What a plan costs for a billing period and a number of seats. */
export function cost(plan: Plan, period: Period, seats: number): { each: string; total: string; amount: number } {
  const each = plan[period];
  const amount = each * seats * (period === 'yearly' ? 12 : 1);
  return {
    each: each ? `${money(each)} per seat each month${period === 'yearly' ? ', billed yearly' : ''}` : 'Free',
    total: each ? `${money(amount, 2)} ${period === 'yearly' ? 'a year' : 'a month'} for ${seats} seats` : `No charge for ${seats} seats`,
    amount,
  };
}

export const card = { brand: 'Visa', last4: '4242', expires: '12/26', name: 'Ada Lovelace' };
export const details = { email: 'finance@lumen.example', company: 'Lumen Works Ltd', taxId: 'GB 123 4567 89' };

/** A type alias, not an interface: table rows must be assignable to a plain record. */
export type Invoice = { id: string; date: string; period: string; status: 'Paid' | 'Due' | 'Refunded'; amount: number };
const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
/** Monthly invoices before the move to yearly billing in January 2026, and the yearly one since. */
export const invoices: Invoice[] = [
  { id: 'INV-2061', date: '2026-12-01', period: 'Team training, December 2026', status: 'Due', amount: 120 },
  { id: 'INV-2059', date: '2026-11-01', period: 'Team training, November 2026', status: 'Paid', amount: 120 },
  { id: 'INV-2057', date: '2026-10-01', period: 'Team training, October 2026', status: 'Paid', amount: 120 },
  { id: 'INV-2048', date: '2026-07-14', period: '3 extra seats, July to December 2026', status: 'Paid', amount: 558 },
  { id: 'INV-2031', date: '2026-01-01', period: 'Business, yearly, 2026', status: 'Paid', amount: 6324 },
  ...Array.from({ length: 12 }, (_, i): Invoice => {
    const month = 11 - i;
    return { id: `INV-${2019 - i}`, date: `2025-${String(month + 1).padStart(2, '0')}-01`, period: `Pro, ${MONTHS[month]} 2025`, status: month === 5 ? 'Refunded' : 'Paid', amount: month >= 6 ? 323 : 266 };
  }),
];
export const invoiceColumns: DataTableColumn<Invoice>[] = [
  { key: 'id', label: 'Invoice', sortable: true, stack: 'title' },
  { key: 'date', label: 'Date', type: 'date', sortable: true },
  { key: 'period', label: 'For', stack: 'hide' },
  { key: 'status', label: 'Status', type: 'badge', tones: { Paid: 'success', Due: 'warning', Refunded: 'neutral' } },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'end', sortable: true },
];

/** An invoice as a text file, for the download. Your provider gives you a PDF in a real app. */
export function invoiceText(invoice: Invoice, to: typeof details): string {
  return [`Invoice ${invoice.id}`, `Date: ${invoice.date}`, `To: ${to.company} (${to.taxId})`, '', invoice.period, `Total: ${money(invoice.amount, 2)}`, `Status: ${invoice.status}`].join('\n');
}

const now = cost(business, subscription.period, subscription.seats);

export const data = {
  plans,
  subscription,
  planName: business.label,
  each: now.each,
  total: now.total,
  seats: `${subscription.seats}`,
  seatsMin: subscription.used,
  usage: [
    { id: 'seats', label: 'Seats', value: subscription.used, max: subscription.seats, text: `${subscription.used} of ${subscription.seats}` },
    { id: 'storage', label: 'Storage', value: 214, max: 250, text: '214 of 250 GB' },
    { id: 'requests', label: 'API requests this month', value: 1.3, max: 5, text: '1.3M of 5M' },
    { id: 'runs', label: 'Automation runs this month', value: 21.3, max: 20, text: '21,300 of 20,000' },
  ],
  card,
  cardText: `${card.brand} ending in ${card.last4}`,
  details,
  renews: subscription.renews,
  invoices,
  invoiceColumns,
  years: [{ value: 'all', label: 'All years' }, { value: '2026', label: '2026' }, { value: '2025', label: '2025' }],
};
export type BillingData = typeof data;
