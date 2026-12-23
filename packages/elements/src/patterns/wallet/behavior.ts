/**
 * Behaviour of the wallet: cards freeze and unfreeze; Send is checked against the balance and lands in the list; Top
 * up adds money; Request copies a payment link; Statements downloads the transactions; the list is narrowed by money in
 * or out and by search, with an empty state; a transaction opens its details in a sheet, with a receipt to save; the
 * budget and the spending chart follow every payment.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real app, payments, freezing and statements are requests to your server.
 */
import type { PmSelect } from '../../components/select';
import type { PmSegmented } from '../../components/segmented';
import type { PmNumberInput } from '../../components/number-input';
import type { PmMeter } from '../../components/meter';
import type { PmInput } from '../../components/input';
import type { PmFormatNumber } from '../../components/format-number';
import type { PmFilterBar } from '../../components/filter-bar';
import type { PmChart } from '../../components/chart';
import type { PmDialog } from '../../components/dialog';
import type { PmButton } from '../../components/button';
import { toast } from '../../toast';
import { downloadCsv, downloadFile } from '../../utils/download';
import { type Transaction, type WalletData, kindOf, money, row, sendMoney, spending, topUp } from './data';
import { closestTarget, copyText, keepFocus, part, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: WalletData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const all: Transaction[] = [...data.transactions];
  let balance = data.balance;
  let serial = 0;

  const make = (tag: string, props: Record<string, unknown> = {}, className = '', children: (Node | string)[] = []) => {
    const el = Object.assign(document.createElement(tag), props);
    if (className) el.className = className;
    el.append(...children);
    return el;
  };

  /* ---- Balance, budget and the spending chart ---- */
  const totals = () => {
    ref<PmFormatNumber>('balance').value = Math.round(balance * 100) / 100;
    const { total, labels, values } = spending(all);
    Object.assign(ref<PmMeter>('budget'), { value: total, valueText: `${money(total)} of ${money(data.budget)}` });
    Object.assign(ref<PmChart>('chart'), { labels, values });
  };

  /* ---- Cards: freeze and unfreeze ---- */
  root.addEventListener('pm-change', (e) => {
    const toggle = closestTarget<HTMLElement & { checked: boolean }>(e, '[data-freeze]');
    if (!toggle) return;
    const card = data.cards.find((c) => c.id === toggle.dataset['freeze']);
    if (!card) return;
    const badge = part<HTMLElement & { tone: string }>(root, `[data-status="${card.id}"]`);
    badge.textContent = toggle.checked ? 'Frozen' : 'Active';
    badge.tone = toggle.checked ? 'info' : 'success';
    toast({ title: toggle.checked ? `${card.name} card frozen` : `${card.name} card is active again`, description: toggle.checked ? 'Payments with it are declined until you unfreeze it.' : undefined, id: `freeze-${card.id}` });
  }, on);

  /* ---- The list: money in or out, search; days with nothing left are hidden ---- */
  const filter = ref<PmFilterBar>('filter');
  const kind = ref<PmSegmented>('kind');
  const region = ref('region');
  const paint = () => {
    const words = filter.value.trim().toLowerCase();
    let shown = 0;
    for (const day of root.querySelectorAll<HTMLElement>('[data-day]')) {
      let inDay = 0;
      for (const item of day.querySelectorAll<HTMLElement>('[data-id]')) {
        const t = all.find((x) => x.id === item.dataset['id']);
        if (!t) continue;
        item.hidden = (kind.value !== 'all' && kindOf(t) !== kind.value) || (!!words && !`${t.title} ${t.category} ${t.note ?? ''}`.toLowerCase().includes(words));
        if (!item.hidden) inDay++;
      }
      day.hidden = inDay === 0;
      shown += inDay;
    }
    filter.active = kind.value === 'all' ? 0 : 1;
    ref('summary').textContent = shown === all.length ? `${all.length} recent transactions` : `${shown} of ${all.length} transactions`;
    if (region.dataset['state'] !== 'loading') region.dataset['state'] = shown ? 'ready' : 'empty';
  };
  filter.addEventListener('pm-search', paint, on);
  kind.addEventListener('pm-change', paint, on);
  const clear = () => { filter.value = ''; kind.value = 'all'; paint(); };
  filter.addEventListener('pm-clear', clear, on);

  /** A new transaction on top of today's list (a new "Today" group when there is none yet). */
  const add = (t: Transaction) => {
    all.unshift(t);
    let day = root.querySelector<HTMLElement>('[data-day="Today"]');
    if (!day) {
      day = make('section', {}, 'pm-stack pm-gap-2', [
        make('h3', { textContent: 'Today' }, 'pm-text-sm pm-muted'),
        make('pm-list', { bordered: true, divided: true, label: 'Transactions, Today' }),
      ]);
      day.dataset['day'] = 'Today';
      day.setAttribute('aria-label', 'Today');
      ref('days').prepend(day);
    }
    const r = row(t);
    const icon = make('span', { slot: 'start' }, 'pm-feature-icon', [make('pm-icon', { name: t.icon })]);
    icon.dataset['tone'] = t.tone;
    const item = make('pm-list-item', { heading: r.title, description: r.detail, interactive: true, value: t.id }, '', [
      icon,
      make('strong', { slot: 'end', textContent: r.amountText }, 'pm-tabular'),
    ]);
    item.dataset['id'] = t.id;
    part(day, 'pm-list').prepend(item);
    totals();
    paint();
  };

  /** A dialog can be closed before the answer comes: the page says then that it failed, and leads back to what was typed. */
  const failed = (dialog: PmDialog, heading: string, opener: string) => {
    if (dialog.open) return;
    // The dialog gives the focus back to the button that opens it: this message is gone by then.
    const onClick = () => { part(root, `[data-action="${opener}"]`).focus(); void dialog.show(); };
    toast({ title: heading, description: 'Your balance is as it was.', tone: 'danger', action: { label: 'Open', onClick } });
  };

  /* ---- Send money: checked against the balance ---- */
  const send = ref<PmDialog>('send');
  const to = ref<PmSelect>('to');
  const amount = ref<PmNumberInput>('amount');
  const note = ref<PmInput>('note');
  const pay = async () => {
    const value = Math.round(Number(amount.value) * 100) / 100;
    to.error = to.value ? '' : 'Choose who to pay.';
    amount.error = !(value > 0) ? 'Enter an amount.' : value > balance ? `That is more than your balance of ${money(balance)}.` : '';
    if (to.error || amount.error) { (to.error ? to : amount).focus(); return; }
    const payment = { to: to.value, amount: value, note: note.value.trim() };
    const sent = await request(() => sendMoney(payment), { button: ref<PmButton>('pay'), failed: ref('send-failed'), signal: off.signal });
    if ('error' in sent) failed(send, 'The money was not sent', 'send');
    if (!sent.ok) return;
    const name = data.contacts.find((c) => c.value === payment.to)?.label ?? payment.to;
    balance -= value;
    add({ id: `new-${++serial}`, title: name, category: 'Transfer', note: payment.note, day: 'Today', time: 'Just now', amount: -value, card: 'everyday', icon: 'arrow-up-right', tone: 'accent' });
    void send.close();
    toast({ title: `${money(value)} sent to ${name}`, tone: 'success' });
  };
  ref<HTMLFormElement>('send-form').addEventListener('submit', (e) => { e.preventDefault(); void pay(); }, on);

  /* ---- Top up: from the bank account ---- */
  const topUpDialog = ref<PmDialog>('top-up');
  const more = ref<PmNumberInput>('top-up-amount');
  const addMoney = async () => {
    const value = Math.round(Number(more.value) * 100) / 100;
    more.error = value > 0 ? '' : 'Enter an amount.';
    if (more.error) { more.focus(); return; }
    const added = await request(() => topUp(value), { button: ref<PmButton>('add'), failed: ref('top-up-failed'), signal: off.signal });
    if ('error' in added) failed(topUpDialog, 'The money was not added', 'top-up');
    if (!added.ok) return;
    balance += value;
    add({ id: `new-${++serial}`, title: 'Top up', category: 'From your bank', day: 'Today', time: 'Just now', amount: value, card: '', icon: 'plus', tone: 'success' });
    void topUpDialog.close();
    toast({ title: `${money(value)} added`, tone: 'success' });
  };
  ref<HTMLFormElement>('top-up-form').addEventListener('submit', (e) => { e.preventDefault(); void addMoney(); }, on);

  /* ---- A transaction's details, and its receipt as a file ---- */
  const detail = ref<PmDialog>('detail');
  let opened: Transaction | undefined;
  const cardOf = (t: Transaction) => {
    const card = data.cards.find((c) => c.id === t.card);
    return card ? `${card.name} ·· ${card.last4}` : 'Wallet balance';
  };
  const receipt = () => {
    const t = opened;
    if (t) downloadFile(`receipt-${t.id}.txt`, [t.title, money(t.amount, true), t.category, `${t.day}, ${t.time}`, cardOf(t)].join('\n'));
  };
  const open = (id: string) => {
    const t = all.find((x) => x.id === id);
    if (!t) return;
    opened = t;
    detail.setAttribute('heading', t.title);
    ref('detail-amount').textContent = money(t.amount, true);
    ref('detail-category').textContent = t.note ? `${t.category}: ${t.note}` : t.category;
    ref('detail-when').textContent = `${t.day}, ${t.time}`;
    ref('detail-card').textContent = cardOf(t);
    ref('detail-kind').textContent = t.amount < 0 ? 'Money out' : 'Money in';
    void detail.show();
  };
  root.addEventListener('pm-select', (e) => {
    const item = closestTarget<HTMLElement>(e, '[data-id]');
    if (item) open(item.dataset['id'] ?? '');
  }, on);

  /* ---- Statements: the transactions as a CSV file ---- */
  const statement = () => {
    downloadCsv('statement-december.csv', all, [
      { key: 'day', label: 'Day' }, { key: 'time', label: 'Time' }, { key: 'title', label: 'Description' },
      { key: 'category', label: 'Category' }, { key: 'amount', label: 'Amount' },
    ]);
    toast({ title: 'Statement downloaded', description: `${all.length} transactions.` });
  };

  const actions: Record<string, () => void | Promise<void>> = {
    send: () => {
      // A payment that is on its way or that failed is still there, as it was typed.
      if (!ref<PmButton>('pay').loading && ref('send-failed').hidden) for (const field of [to, amount, note]) Object.assign(field, { value: '', error: '' });
      void send.show();
    },
    'cancel-send': () => { ref('send-failed').hidden = true; void send.close(); },
    pay,
    'top-up': () => {
      more.error = '';
      void topUpDialog.show();
    },
    'cancel-top-up': () => { ref('top-up-failed').hidden = true; void topUpDialog.close(); },
    add: addMoney,
    request: async () => {
      if (await copyText(data.payLink)) toast({ title: 'Payment link copied', description: 'Send it to anyone: they can pay you without the app.', tone: 'success' });
      else toast({ title: 'The link could not be copied', description: data.payLink, tone: 'warning' });
    },
    statement,
    clear,
    'close-detail': () => void detail.close(),
    receipt,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => off.abort();
}
