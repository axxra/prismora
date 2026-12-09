/**
 * Sample wallet. Replace `cards`, `balance`, `budget`, `contacts` and `transactions` with what your API returns: the
 * days, the spending by category and every amount on the page are worked out from them, and the page and
 * `behavior.ts` read nothing else. Amounts are numbers (negative: money out); `money()` writes them.
 */

export type Tone = 'accent' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface PayCard { id: string; name: string; last4: string; expires: string; network: string; frozen: boolean }
export interface Transaction {
  id: string;
  title: string;
  category: string;
  /** The day it belongs to, as the list heads it. */
  day: string;
  time: string;
  amount: number;
  card: string;
  icon: string;
  tone: Tone;
}

export const CURRENCY = 'USD';
const formatter = new Intl.NumberFormat('en-US', { style: 'currency', currency: CURRENCY });
/** An amount as text, with its sign for money in and out ("+$12.00", "−$4.50"). */
export const money = (n: number, signed = false) => `${signed ? (n < 0 ? '−' : '+') : ''}${formatter.format(Math.abs(n))}`;

export const cards: PayCard[] = [
  { id: 'everyday', name: 'Everyday', last4: '4821', expires: '09/29', network: 'Visa', frozen: false },
  { id: 'travel', name: 'Travel', last4: '7730', expires: '03/28', network: 'Mastercard', frozen: false },
  { id: 'online', name: 'Online only', last4: '1056', expires: '11/27', network: 'Visa', frozen: true },
];

export const contacts = [
  { value: 'grace', label: 'Grace Hopper' },
  { value: 'alan', label: 'Alan Turing' },
  { value: 'katherine', label: 'Katherine Johnson' },
  { value: 'linus', label: 'Linus Torvalds' },
];

export const transactions: Transaction[] = [
  { id: 't1', title: 'Corner Café', category: 'Eating out', day: 'Today', time: '08:42', amount: -4.5, card: 'everyday', icon: 'coffee', tone: 'warning' },
  { id: 't2', title: 'Grace Hopper', category: 'Transfer', day: 'Today', time: '07:15', amount: 32, card: 'everyday', icon: 'arrow-down-left', tone: 'success' },
  { id: 't3', title: 'FreshMart', category: 'Groceries', day: 'Yesterday', time: '18:20', amount: -68.4, card: 'everyday', icon: 'shopping-basket', tone: 'info' },
  { id: 't4', title: 'City Transit', category: 'Transport', day: 'Yesterday', time: '08:05', amount: -2.9, card: 'travel', icon: 'car', tone: 'secondary' },
  { id: 't5', title: 'Salary, Lumen Labs', category: 'Income', day: 'Monday 7 December', time: '09:00', amount: 3200, card: 'everyday', icon: 'landmark', tone: 'success' },
  { id: 't6', title: 'Streamly', category: 'Subscriptions', day: 'Monday 7 December', time: '06:00', amount: -11.99, card: 'online', icon: 'film', tone: 'accent' },
  { id: 't7', title: 'Green Grocer', category: 'Groceries', day: 'Sunday 6 December', time: '11:32', amount: -23.15, card: 'everyday', icon: 'shopping-basket', tone: 'info' },
  { id: 't8', title: 'Pizza Napoli', category: 'Eating out', day: 'Sunday 6 December', time: '20:14', amount: -38, card: 'travel', icon: 'pizza', tone: 'warning' },
];

/** Money in and out, and the categories of what went out. */
export const kindOf = (t: Pick<Transaction, 'amount'>) => (t.amount < 0 ? 'out' : 'in');

/** Spending by category in whole dollars, largest first, for the donut. */
export function spending(list: Transaction[]): { labels: string[]; values: number[] } {
  const by = new Map<string, number>();
  for (const t of list) if (t.amount < 0) by.set(t.category, (by.get(t.category) ?? 0) - t.amount);
  const rows = [...by].sort((a, b) => b[1] - a[1]);
  return { labels: rows.map(([l]) => l), values: rows.map(([, v]) => Math.round(v)) };
}

/** A transaction as the list shows it. */
export const row = (t: Transaction) => ({ ...t, kind: kindOf(t), amountText: money(t.amount, true), detail: `${t.category} · ${t.time}` });

/** Transactions under their day, in the order they came. */
export function days(list: Transaction[]) {
  const out: { label: string; items: ReturnType<typeof row>[] }[] = [];
  for (const t of list) {
    const day = out.find((d) => d.label === t.day) ?? out[out.push({ label: t.day, items: [] }) - 1]!;
    day.items.push(row(t));
  }
  return out;
}

const balance = 2480.55;
const budget = 1800;
/** Spent this month before the transactions above (the list shows the last few days only). */
const spentBefore = 1052.3;
const spent = spentBefore + transactions.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
const split = spending(transactions);

export const data = {
  balance,
  budget,
  spentBefore,
  spent: Math.round(spent * 100) / 100,
  spentText: `${money(spent)} of ${money(budget)}`,
  cards: cards.map((c) => ({ ...c, status: c.frozen ? 'Frozen' : 'Active', tone: (c.frozen ? 'info' : 'success') as Tone })),
  contacts,
  transactions,
  days: days(transactions),
  categories: split.labels,
  amounts: split.values,
};
export type WalletData = typeof data;
