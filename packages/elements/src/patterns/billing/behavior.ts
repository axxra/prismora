/**
 * Behaviour of the billing page: the price follows the plan, the billing period and the seats; the plan can be
 * changed, cancelled and kept; the card form is checked; details are edited; invoices are filtered, opened, paid
 * and downloaded.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real app the card fields come from your payment provider, and each action here is a request to it.
 */
import type { PmMeter } from '../../components/meter';
import type { PmSelect } from '../../components/select';
import type { PmSegmented } from '../../components/segmented';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmNumberInput } from '../../components/number-input';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import type { PmBadge } from '../../components/badge';
import type { PmAlert } from '../../components/alert';
import type { PmDataTable } from '../../components/data-table';
import { isCardNumber, isEmailAddress, isOneOf } from '../../utils/validate';
import type { PmDialog } from '../../components/dialog';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { downloadFile } from '../../utils/download';
import { type BillingData, type Invoice, PERIODS, cost, invoiceText, money } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { formatDate } from '../../utils/format';
import { closestTarget, keepFocus, refs } from '../../utils/dom';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: BillingData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const dialog = (name: string) => ref<PmDialog>(`${name}-dialog`);

  /* ---- Plan: the price follows the plan, the period and the seats ---- */
  const first = data.plans.find((p) => p.value === data.subscription.plan) ?? data.plans[0];
  if (!first) throw new Error('The billing page needs at least one plan');
  let plan = first;
  let details = { ...data.details };
  let invoices: Invoice[] = data.invoices.map((i) => ({ ...i }));
  const period = ref<PmSegmented>('period');
  const seats = ref<PmNumberInput>('seats');
  const showPlan = () => {
    const count = Math.max(data.seatsMin, Math.round(Number(seats.value)) || data.subscription.seats);
    const every = period.value || data.subscription.period;
    const price = cost(plan, isOneOf(PERIODS, every) ? every : data.subscription.period, count);
    ref('plan-name').textContent = plan.label;
    ref('each').textContent = price.each;
    ref('total').textContent = price.total;
    ref('next').textContent = price.amount ? `${data.renews}, ${money(price.amount)}` : 'Nothing to pay';
    const meter = root.querySelector<PmMeter>('[data-usage="seats"]');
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
    ref<PmAlert>('ending').hidden = !is;
    ref<PmButton>('cancel-plan').hidden = is;
    Object.assign(ref<PmBadge>('plan-state'), { tone: is ? 'danger' : 'success', textContent: is ? 'Ends soon' : 'Active' });
  };

  /* ---- Card: checked like a payment form ---- */
  const saveCard = async () => {
    const name = ref<PmInput>('card-name');
    const number = ref<PmInput>('card-number');
    const exp = ref<PmInput>('card-exp');
    const code = ref<PmInput>('card-code');
    const digits = number.value.replace(/\D/g, '');
    const [month, year] = exp.value.split('/').map(Number);
    const now = new Date();
    const expired = !month || month > 12 || year === undefined || 2000 + year < now.getFullYear() || (2000 + year === now.getFullYear() && month < now.getMonth() + 1);
    name.error = name.value.trim() ? '' : 'Enter the name on the card.';
    number.error = isCardNumber(digits) ? '' : 'This card number is not valid. Check the digits.';
    exp.error = !/^\d\d\/\d\d$/.test(exp.value) ? 'Enter the month and year, like 08/29.' : expired ? 'This card has expired.' : '';
    const amex = /^3[47]/.test(digits);
    code.error = code.value.length === (amex ? 4 : 3) ? '' : `Enter the ${amex ? '4 digits on the front' : '3 digits on the back'}.`;
    const wrong = [name, number, exp, code].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const brand = digits.startsWith('4') ? 'Visa' : /^5[1-5]|^2[2-7]/.test(digits) ? 'Mastercard' : amex ? 'American Express' : 'Card';
    ref('card-text').textContent = `${brand} ending in ${digits.slice(-4)}`;
    Object.assign(ref<PmBadge>('card-expires'), { tone: 'neutral', textContent: `Expires ${exp.value}` });
    // The whole number and the code do not stay in the page.
    ref<HTMLFormElement>('card-form').reset();
    // The dialog gives the focus back to the button that opened it. When that is the alert's, it goes on to the card's own.
    await dialog('card').close();
    keepFocus(() => { ref<PmAlert>('expiring').hidden = true; });
    toast({ title: 'Card saved', description: `${brand} ending in ${digits.slice(-4)}`, tone: 'success' });
  };
  ref<HTMLFormElement>('card-form').addEventListener('submit', (e) => { e.preventDefault(); void saveCard(); }, on);

  /* ---- Billing details ---- */
  const saveDetails = () => {
    const email = ref<PmInput>('edit-email');
    const company = ref<PmInput>('edit-company');
    email.error = isEmailAddress(email.value.trim()) ? '' : 'Enter a full email address.';
    company.error = company.value.trim() ? '' : 'Enter the company name.';
    const wrong = [email, company].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    details = { email: email.value.trim(), company: company.value.trim(), taxId: ref<PmInput>('edit-tax').value.trim() };
    ref('detail-email').textContent = details.email;
    ref('detail-company').textContent = details.company;
    ref('detail-tax').textContent = details.taxId || 'None';
    void dialog('details').close();
    toast({ title: 'Billing details saved', tone: 'success' });
  };
  ref<HTMLFormElement>('details-form').addEventListener('submit', (e) => { e.preventDefault(); saveDetails(); }, on);

  /* ---- Invoices: a year filter, a row opens the invoice ---- */
  const table = ref<PmDataTable<Invoice>>('invoices');
  const year = ref<PmSelect>('year');
  let open: Invoice | undefined;
  const showInvoices = () => { table.rows = invoices.filter((i) => !year.value || year.value === 'all' || i.date.startsWith(year.value)); };
  const showInvoice = () => {
    if (!open) return;
    ref('invoice-id').textContent = open.id;
    ref('invoice-date').textContent = formatDate(`${open.date}T00:00:00`, 'long', 'en-GB');
    ref('invoice-period').textContent = open.period;
    ref('invoice-amount').textContent = money(open.amount);
    Object.assign(ref<PmBadge>('invoice-status'), { tone: open.status === 'Paid' ? 'success' : open.status === 'Due' ? 'warning' : 'neutral', textContent: open.status });
    ref<PmButton>('pay').hidden = open.status !== 'Due';
  };
  year.addEventListener('pm-change', () => { table.page = 1; showInvoices(); }, on);
  table.addEventListener('pm-row-click', (e) => {
    open = invoices.find((i) => i.id === e.detail.row.id);
    showInvoice();
    void dialog('invoice').show();
  }, on);

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    plan: () => { ref<PmRadioGroup>('plan').value = plan.value; void dialog('plan').show(); },
    'close-plan': () => void dialog('plan').close(),
    'save-plan': () => {
      const next = data.plans.find((p) => p.value === ref<PmRadioGroup>('plan').value);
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
      // form.reset() restores attributes. Wrappers may have supplied the value as a property.
      ref<PmInput>('card-name').value = data.card.name;
      for (const name of ['card-name', 'card-number', 'card-exp', 'card-code']) ref<Field>(name).error = '';
      void dialog('card').show();
    },
    'close-card': () => void dialog('card').close(),
    'save-card': saveCard,
    details: () => {
      Object.assign(ref<PmInput>('edit-email'), { value: details.email, error: '' });
      Object.assign(ref<PmInput>('edit-company'), { value: details.company, error: '' });
      ref<PmInput>('edit-tax').value = details.taxId;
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
    download: () => { if (open) downloadFile(`${open.id}.txt`, invoiceText(open, details)); },
    export: () => table.exportCsv('invoices.csv'),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => { off.abort(); stopShell(); };
}
