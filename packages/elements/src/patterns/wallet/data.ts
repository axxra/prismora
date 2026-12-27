/**
 * Sample wallet. Replace `cards`, `balance`, `budget`, `contacts`, `transactions` and `earlier` with what your API
 * returns, and `sendMoney` and `topUp` with requests to it: the days, the spending by category and every amount on the
 * page are worked out from them, and the page and `behavior.ts` read nothing else. Amounts are numbers (negative: money
 * out); `money()` writes them.
 */
import { formatCurrency } from '../../utils/format';

export type Tone = 'accent' | 'secondary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';

export interface PayCard { id: string; name: string; last4: string; expires: string; network: string; frozen: boolean }
export interface Transaction {
  id: string;
  title: string;
  category: string;
  /** What the sender wrote; the list shows it instead of the category. */
  note?: string;
  /** The day it belongs to, as the list heads it. */
  day: string;
  time: string;
  amount: number;
  card: string;
  icon: string;
  tone: Tone;
}

export const CURRENCY = 'USD';
/** An amount as text, with its sign for money in and out ("+$12.00", "−$4.50"). */
export const money = (n: number, signed = false) => `${signed ? (n < 0 ? '−' : '+') : ''}${formatCurrency(Math.abs(n), CURRENCY, 'en-US')}`;

export const cards: PayCard[] = [
  { id: 'everyday', name: 'Everyday', last4: '4821', expires: '09/29', network: 'Visa', frozen: false },
  { id: 'travel', name: 'Travel', last4: '7730', expires: '03/28', network: 'Mastercard', frozen: false },
  { id: 'online', name: 'Online only', last4: '1056', expires: '11/27', network: 'Visa', frozen: true },
];

const toneOf = (card: PayCard): Tone => (card.frozen ? 'info' : 'success');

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
  { id: 't5', title: 'Salary, Lumen Works', category: 'Income', day: 'Monday 7 December', time: '09:00', amount: 3200, card: 'everyday', icon: 'landmark', tone: 'success' },
  { id: 't6', title: 'Streamly', category: 'Subscriptions', day: 'Monday 7 December', time: '06:00', amount: -11.99, card: 'online', icon: 'film', tone: 'accent' },
  { id: 't7', title: 'Pizza Napoli', category: 'Eating out', day: 'Sunday 6 December', time: '20:14', amount: -38, card: 'travel', icon: 'pizza', tone: 'warning' },
  { id: 't8', title: 'Green Grocer', category: 'Groceries', day: 'Sunday 6 December', time: '11:32', amount: -23.15, card: 'everyday', icon: 'shopping-basket', tone: 'info' },
];

/** Money in and out, and the categories of what went out. */
export const kindOf = (t: Pick<Transaction, 'amount'>) => (t.amount < 0 ? 'out' : 'in');

/** What went out this month before the transactions above, by category (the list shows the last few days only). */
const earlier: Record<string, number> = { Home: 410, Groceries: 312.4, 'Eating out': 186.9, Transport: 94.5, Subscriptions: 48.5 };

/** What went out this month: all of it, and each category in whole dollars, largest first, for the donut. */
export function spending(list: Transaction[]): { total: number; labels: string[]; values: number[] } {
  const by = new Map(Object.entries(earlier));
  for (const t of list) if (t.amount < 0) by.set(t.category, (by.get(t.category) ?? 0) - t.amount);
  const rows = [...by].sort((a, b) => b[1] - a[1]);
  return { total: Math.round(rows.reduce((sum, [, v]) => sum + v, 0) * 100) / 100, labels: rows.map(([l]) => l), values: rows.map(([, v]) => Math.round(v)) };
}

/** A transaction as the list shows it. */
export const row = (t: Transaction) => ({ ...t, kind: kindOf(t), amountText: money(t.amount, true), detail: `${t.note || t.category} · ${t.time}` });

/** Transactions under their day, in the order they came. */
export function days(list: Transaction[]) {
  const out: { label: string; items: ReturnType<typeof row>[] }[] = [];
  for (const t of list) {
    const day = out.find((d) => d.label === t.day);
    if (day) day.items.push(row(t)); else out.push({ label: t.day, items: [row(t)] });
  }
  return out;
}

/** Sends the money, after a moment. In your app ask your server, and throw when it was not sent: the dialog says so and keeps what was entered. */
export function sendMoney(_payment: { to: string; amount: number; note: string }): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

/** Adds money from the bank account, after a moment. In your app ask your server, and throw when it was not added. */
export function topUp(_amount: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

const balance = 2480.55;
const budget = 1800;
const spent = spending(transactions);

export const data = {
  balance,
  budget,
  spent: spent.total,
  spentText: `${money(spent.total)} of ${money(budget)}`,
  cards: cards.map((c) => ({ ...c, status: c.frozen ? 'Frozen' : 'Active', tone: toneOf(c) })),
  contacts,
  transactions,
  days: days(transactions),
  /** Line above the list; the page updates it as filters change. */
  summary: `${transactions.length} recent transactions`,
  /** Whoever opens it can pay you, without the app. */
  payLink: 'https://lumen.example/pay/ada',
  /** Where a top-up comes from. */
  bank: 'your bank account ending in 0142',
  categories: spent.labels,
  amounts: spent.values,
};
export type WalletData = typeof data;
