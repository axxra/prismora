/**
 * Sample data for the invoice page. Replace `invoice` with one from your API: the amounts and the text of the
 * downloaded copy are worked out from it, and the page and `behavior.ts` read nothing else.
 */
import type { TableColumn } from '../../table-core';
import { formatCurrency } from '../../utils/format';

/** One line of the invoice. A type alias, not an interface: table rows must be assignable to a plain record. */
export type Line = { description: string; quantity: number; unit: number; amount: number };

export interface Party { name: string; lines: string[]; email: string; taxId: string }

const lines: Line[] = [
  ['Business plan, 20 seats (December 2026)', 20, 39],
  ['Extra storage, 500 GB', 1, 45],
  ['Priority support', 1, 120],
  ['Onboarding workshop (half day)', 1, 600],
].map(([description, quantity, unit]) => ({ description: String(description), quantity: Number(quantity), unit: Number(unit), amount: Number(quantity) * Number(unit) }));

const taxRate = 0.2;
const subtotal = lines.reduce((sum, l) => sum + l.amount, 0);
const tax = Math.round(subtotal * taxRate * 100) / 100;
const total = subtotal + tax;
export const money = (n: number) => formatCurrency(n, 'USD', 'en-US');

const columns: TableColumn<Line>[] = [
  { key: 'description', label: 'Description', stack: 'title' },
  { key: 'quantity', label: 'Qty', type: 'number', align: 'end' },
  { key: 'unit', label: 'Unit price', type: 'currency', align: 'end' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'end' },
];

const from: Party = { name: 'Lumen Software Ltd', lines: ['12 Paradise Street', 'Liverpool L1 3EU', 'United Kingdom'], email: 'billing@lumen.example', taxId: 'GB 123 4567 89' };
const to: Party = { name: 'Northwind Traders', lines: ['Attn. Grace Hopper', '350 Fifth Avenue', 'New York, NY 10118', 'United States'], email: 'accounts@northwind.example', taxId: 'US 98-7654321' };

export const data = {
  invoice: {
    number: 'INV-2061',
    status: 'Due',
    issued: '1 December 2026',
    due: '31 December 2026',
    order: '#4821',
    terms: 'Net 30',
  },
  from,
  to,
  lines,
  columns,
  totals: [
    { label: 'Subtotal', value: money(subtotal) },
    { label: `VAT (${taxRate * 100}%)`, value: money(tax) },
  ],
  total: money(total),
  /** The number the "amount due" line and Mark as paid work from. */
  amount: total,
  bank: { name: 'Northbank', iban: 'GB82 WEST 1234 5698 7654 32', bic: 'WESTGB2L' },
  note: 'Thank you for your business. Please quote the invoice number with your payment.',
};

export type InvoiceData = typeof data;

/** The invoice as plain text, for the download. */
export function invoiceText(d: InvoiceData, paid: boolean): string {
  const row = (a: string, b: string) => `${a.padEnd(48)}${b.padStart(14)}`;
  return [
    `Invoice ${d.invoice.number}`, `Issued ${d.invoice.issued} · due ${d.invoice.due}`, '',
    'From', d.from.name, ...d.from.lines, '', 'Bill to', d.to.name, ...d.to.lines, '',
    ...d.lines.map((l) => row(`${l.description} × ${l.quantity}`, money(l.amount))),
    '', ...d.totals.map((t) => row(t.label, t.value)), row('Total', d.total), row('Amount due', paid ? money(0) : d.total), '',
    `Pay to ${d.bank.name}, IBAN ${d.bank.iban}, BIC ${d.bank.bic}, reference ${d.invoice.number}.`,
  ].join('\n');
}
