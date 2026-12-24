/**
 * Sample data for the invoice page. Replace `invoice`, `from`, `to`, `lines`, `totals` and `total` with an invoice from
 * your API: the page, the downloaded copy and `behavior.ts` read nothing else. Amounts are shown as they are given: your
 * server works them out.
 */
import type { TableColumn } from '../../table-core';
import { formatCurrency } from '../../utils/format';

/** One line of the invoice. A type alias, not an interface: table rows must be assignable to a plain record. */
export type Line = { description: string; quantity: number; unit: number; amount: number };

export interface Party { name: string; lines: string[]; email: string; taxId: string }

const lines: Line[] = [
  { description: 'Desk lamp, brass', quantity: 6, unit: 189, amount: 1134 },
  { description: 'Linen cushion cover, sand', quantity: 8, unit: 34, amount: 272 },
  { description: 'Ceramic mug, glazed blue', quantity: 12, unit: 18, amount: 216 },
  { description: 'Delivery to London', quantity: 1, unit: 28, amount: 28 },
];
const amount = 1980;
export const money = (n: number) => formatCurrency(n, 'USD', 'en-US');

const columns: TableColumn<Line>[] = [
  { key: 'description', label: 'Description', stack: 'title' },
  { key: 'quantity', label: 'Qty', type: 'number', align: 'end' },
  { key: 'unit', label: 'Unit price', type: 'currency', align: 'end' },
  { key: 'amount', label: 'Amount', type: 'currency', align: 'end' },
];

const from: Party = { name: 'Lumen Works Ltd', lines: ['12 Paradise Street', 'Liverpool L1 3EU', 'United Kingdom'], email: 'billing@lumen.example', taxId: 'GB 123 4567 89' };
const to: Party = { name: 'Fabrikam Ltd', lines: ['Attn. Alan Turing', '1 Sample Street', 'London EC1A 1AA', 'United Kingdom'], email: 'accounts@fabrikam.example', taxId: 'GB 987 6543 21' };

export const data = {
  invoice: {
    number: 'INV-4861',
    status: 'Due',
    issued: '2 December 2026',
    due: '1 January 2027',
    order: '#4861',
    terms: 'Net 30',
  },
  from,
  to,
  lines,
  columns,
  totals: [
    { label: 'Subtotal', value: money(1650) },
    { label: 'VAT (20%)', value: money(330) },
  ],
  total: money(amount),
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
