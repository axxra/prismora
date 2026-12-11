/**
 * Behaviour of the billing page: the price follows the plan, the billing period and the seats; the plan can be
 * changed, cancelled and kept; the card form is checked; details are edited; invoices are filtered, opened, paid
 * and downloaded.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real app the card fields come from your payment provider, and each action here is a request to it.
 */
import type { PmDataTable } from '../../components/data-table';
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { type BillingData, type Invoice, type Period, cost, invoiceText } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

/** The check digit every card number carries (the Luhn check). */
function validCard(digits: string): boolean {
  if (!/^\d{13,19}$/.test(digits)) return false;
  let sum = 0;
  [...digits].reverse().forEach((d, i) => {
    const n = Number(d) * (i % 2 ? 2 : 1);
    sum += n > 9 ? n - 9 : n;
  });
  return sum % 10 === 0;
}
function save(name: string, content: string, type: string): void {
  const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(new Blob([content], { type })), download: name });
  link.click();
  // Kept for a minute: Firefox reads a download's blob after the click returns (late on a busy machine), and a
  // URL revoked before then fails the download with an InvalidStateError.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

export function setup(root: HTMLElement, data: BillingData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const dialog = (name: string) => ref<PmDialog>(`${name}-dialog`);
  const money = (n: number) => new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(n);

  /* ---- Plan: the price follows the plan, the period and the seats ---- */
  let plan = data.plans.find((p) => p.value === data.subscription.plan)!;
  let details = { ...data.details };
  let invoices: Invoice[] = data.invoices.map((i) => ({ ...i }));
  const period = ref<Field>('period');
  const seats = ref<Field>('seats');
  const showPlan = () => {
    const count = Math.max(data.seatsMin, Math.round(Number(seats.value)) || data.subscription.seats);
    const price = cost(plan, (period.value || data.subscription.period) as Period, count);
    ref('plan-name').textContent = plan.label;
    ref('each').textContent = price.each;
    ref('total').textContent = price.total;
    ref('next').textContent = price.amount ? `${data.renews}, ${money(price.amount)}` : 'Nothing to pay';
    const meter = root.querySelector('[data-usage="seats"]') as (HTMLElement & { max: number; valueText: string }) | null;
    if (meter) Object.assign(meter, { max: count, valueText: `${data.subscription.used} of ${count}` });
  };
  period.addEventListener('pm-change', () => { showPlan(); toast({ title: `Billed ${period.value}`, tone: 'success', id: 'billing' }); }, on);
  seats.addEventListener('pm-change', () => {
    if (Number(seats.value) < data.seatsMin) seats.value = `${data.seatsMin}`;
    showPlan();
    toast({ title: `${seats.value} seats`, description: ref('total').textContent ?? '', tone: 'success', id: 'billing' });
  }, on);
  // The next invoice shows its amount once the fields exist.
  void customElements.whenDefined('pm-number-input').then(() => { if (!off.signal.aborted) showPlan(); });
  const ending = (is: boolean) => {
    ref('ending').hidden = !is;
    ref('cancel-plan').hidden = is;
    Object.assign(ref('plan-state'), { tone: is ? 'danger' : 'success', textContent: is ? 'Ends soon' : 'Active' });
  };

  /* ---- Card: checked like a payment form ---- */
  const saveCard = () => {
    const name = ref<Field>('card-name');
    const number = ref<Field>('card-number');
    const exp = ref<Field>('card-exp');
    const code = ref<Field>('card-code');
    const digits = number.value.replace(/\D/g, '');
    const [month, year] = exp.value.split('/').map(Number);
    const now = new Date();
    const expired = !month || month > 12 || year === undefined || 2000 + year < now.getFullYear() || (2000 + year === now.getFullYear() && month < now.getMonth() + 1);
    name.error = name.value.trim() ? '' : 'Enter the name on the card.';
    number.error = validCard(digits) ? '' : 'This card number is not valid. Check the digits.';
    exp.error = !/^\d\d\/\d\d$/.test(exp.value) ? 'Enter the month and year, like 08/29.' : expired ? 'This card has expired.' : '';
    code.error = /^\d{3}$/.test(code.value) ? '' : 'Enter the 3 digits on the back.';
    const wrong = [name, number, exp, code].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const brand = digits.startsWith('4') ? 'Visa' : /^5[1-5]|^2[2-7]/.test(digits) ? 'Mastercard' : /^3[47]/.test(digits) ? 'American Express' : 'Card';
    ref('card-text').textContent = `${brand} ending in ${digits.slice(-4)}`;
    Object.assign(ref('card-expires'), { tone: 'neutral', textContent: `Expires ${exp.value}` });
    ref('expiring').hidden = true;
    void dialog('card').close();
    toast({ title: 'Card saved', description: `${brand} ending in ${digits.slice(-4)}`, tone: 'success' });
  };
  ref<HTMLFormElement>('card-form').addEventListener('submit', (e) => { e.preventDefault(); saveCard(); }, on);

  /* ---- Billing details ---- */
  const saveDetails = () => {
    const email = ref<Field>('edit-email');
    const company = ref<Field>('edit-company');
    email.error = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? '' : 'Enter a full email address.';
    company.error = company.value.trim() ? '' : 'Enter the company name.';
    const wrong = [email, company].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    details = { email: email.value.trim(), company: company.value.trim(), taxId: ref<Field>('edit-tax').value.trim() };
    ref('detail-email').textContent = details.email;
    ref('detail-company').textContent = details.company;
    ref('detail-tax').textContent = details.taxId || 'None';
    void dialog('details').close();
    toast({ title: 'Billing details saved', tone: 'success' });
  };
  ref<HTMLFormElement>('details-form').addEventListener('submit', (e) => { e.preventDefault(); saveDetails(); }, on);

  /* ---- Invoices: a year filter, a row opens the invoice ---- */
  const table = ref<PmDataTable>('invoices');
  const year = ref<Field>('year');
  let open: Invoice | undefined;
  const showInvoices = () => { table.rows = invoices.filter((i) => !year.value || year.value === 'all' || i.date.startsWith(year.value)); };
  const showInvoice = () => {
    if (!open) return;
    ref('invoice-id').textContent = open.id;
    ref('invoice-date').textContent = new Intl.DateTimeFormat('en-GB', { dateStyle: 'long' }).format(new Date(`${open.date}T00:00:00`));
    ref('invoice-period').textContent = open.period;
    ref('invoice-amount').textContent = money(open.amount);
    Object.assign(ref('invoice-status'), { tone: open.status === 'Paid' ? 'success' : open.status === 'Due' ? 'warning' : 'neutral', textContent: open.status });
    ref('pay').hidden = open.status !== 'Due';
  };
  year.addEventListener('pm-change', () => { table.page = 1; showInvoices(); }, on);
  table.addEventListener('pm-row-click', (e) => {
    open = invoices.find((i) => i.id === (e as CustomEvent<{ row: Invoice }>).detail.row.id);
    showInvoice();
    void dialog('invoice').show();
  }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    plan: () => { (ref('plan') as Field).value = plan.value; void dialog('plan').show(); },
    'close-plan': () => void dialog('plan').close(),
    'save-plan': () => {
      const next = data.plans.find((p) => p.value === (ref('plan') as Field).value);
      void dialog('plan').close();
      if (!next || next === plan) return;
      plan = next;
      ending(false);
      showPlan();
      toast({ title: `You are on ${plan.label}`, description: ref('total').textContent ?? '', tone: 'success' });
    },
    'cancel-plan': async () => {
      if (!(await confirm({ title: `Cancel the ${plan.label} plan?`, description: `You keep it until ${data.renews}. After that the workspace moves to Starter.`, confirmLabel: 'Cancel plan', cancelLabel: 'Keep plan', tone: 'danger' }))) return;
      ending(true);
      toast({ title: 'The plan is cancelled', description: `It ends on ${data.renews}.`, tone: 'warning' });
    },
    'keep-plan': () => { ending(false); toast({ title: 'The plan continues', tone: 'success' }); },
    card: () => {
      ref<HTMLFormElement>('card-form').reset();
      for (const name of ['card-name', 'card-number', 'card-exp', 'card-code']) ref<Field>(name).error = '';
      void dialog('card').show();
    },
    'close-card': () => void dialog('card').close(),
    'save-card': saveCard,
    details: () => {
      Object.assign(ref('edit-email'), { value: details.email, error: '' });
      Object.assign(ref('edit-company'), { value: details.company, error: '' });
      ref<Field>('edit-tax').value = details.taxId;
      void dialog('details').show();
    },
    'close-details': () => void dialog('details').close(),
    'save-details': saveDetails,
    'close-invoice': () => void dialog('invoice').close(),
    pay: () => {
      if (!open) return;
      open.status = 'Paid';
      invoices = [...invoices];
      showInvoices();
      showInvoice();
      toast({ title: `${open.id} is paid`, description: `${money(open.amount)} charged to ${ref('card-text').textContent}.`, tone: 'success' });
    },
    download: () => { if (open) save(`${open.id}.txt`, invoiceText(open, details), 'text/plain;charset=utf-8'); },
    export: () => table.exportCsv('invoices.csv'),
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (button) void actions[button.dataset['action']!]?.();
  }, on);

  return () => { off.abort(); stopShell(); };
}
