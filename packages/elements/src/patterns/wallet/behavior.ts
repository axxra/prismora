/**
 * Behaviour of the wallet: cards freeze and unfreeze; Send is checked against the balance and lands in the list; Top
 * up adds money; Request makes a payment link; Statements downloads the transactions; the list is narrowed by money in
 * or out and by search, with an empty state; a transaction opens its details in a sheet; the budget and the spending
 * chart follow every payment.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real app, payments, freezing and statements are requests to your server.
 */
import type { PmDialog } from '../../components/dialog';
import { toast } from '../../toast';
import { type Transaction, type WalletData, kindOf, money, row, spending } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: WalletData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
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
    (ref('balance') as HTMLElement & { value: number }).value = Math.round(balance * 100) / 100;
    const spent = data.spentBefore + all.filter((t) => t.amount < 0).reduce((s, t) => s - t.amount, 0);
    Object.assign(ref('budget'), { value: Math.round(spent * 100) / 100, valueText: `${money(spent)} of ${money(data.budget)}` });
    const split = spending(all);
    Object.assign(ref('chart'), { labels: split.labels, values: split.values });
  };

  /* ---- Cards: freeze and unfreeze ---- */
  root.addEventListener('pm-change', (e) => {
    const toggle = (e.target as HTMLElement).closest<HTMLElement & { checked: boolean }>('[data-freeze]');
    if (!toggle) return;
    const card = data.cards.find((c) => c.id === toggle.dataset['freeze'])!;
    const badge = root.querySelector<HTMLElement & { tone: string }>(`[data-status="${card.id}"]`)!;
    badge.textContent = toggle.checked ? 'Frozen' : 'Active';
    badge.tone = toggle.checked ? 'info' : 'success';
    toast({ title: toggle.checked ? `${card.name} card frozen` : `${card.name} card is active again`, description: toggle.checked ? 'Payments with it are declined until you unfreeze it.' : undefined, id: `freeze-${card.id}` });
  }, on);

  /* ---- The list: money in or out, search; days with nothing left are hidden ---- */
  const filter = ref<HTMLElement & { value: string; active: number }>('filter');
  const kind = ref<Field>('kind');
  const region = ref('region');
  const paint = () => {
    const words = filter.value.trim().toLowerCase();
    let shown = 0;
    for (const day of root.querySelectorAll<HTMLElement>('[data-day]')) {
      let inDay = 0;
      for (const item of day.querySelectorAll<HTMLElement>('[data-id]')) {
        const t = all.find((x) => x.id === item.dataset['id'])!;
        item.hidden = (kind.value !== 'all' && kindOf(t) !== kind.value) || (!!words && !`${t.title} ${t.category}`.toLowerCase().includes(words));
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
    day.querySelector('pm-list')!.prepend(item);
    totals();
    paint();
  };

  /* ---- Send money: checked against the balance ---- */
  const send = ref<PmDialog>('send');
  const to = ref<Field>('to');
  const amount = ref<Field>('amount');
  const note = ref<Field>('note');
  const pay = () => {
    const value = Math.round(Number(amount.value) * 100) / 100;
    to.error = to.value ? '' : 'Choose who to pay.';
    amount.error = !(value > 0) ? 'Enter an amount.' : value > balance ? `That is more than your balance of ${money(balance)}.` : '';
    if (to.error || amount.error) { (to.error ? to : amount).focus(); return; }
    const name = data.contacts.find((c) => c.value === to.value)!.label;
    balance -= value;
    add({ id: `new-${++serial}`, title: name, category: note.value.trim() || 'Transfer', day: 'Today', time: 'Just now', amount: -value, card: 'everyday', icon: 'arrow-up-right', tone: 'accent' });
    void send.close();
    toast({ title: `${money(value)} sent to ${name}`, tone: 'success' });
  };
  ref<HTMLFormElement>('send-form').addEventListener('submit', (e) => { e.preventDefault(); pay(); }, on);

  /* ---- A transaction's details ---- */
  const detail = ref<PmDialog>('detail');
  const open = (id: string) => {
    const t = all.find((x) => x.id === id);
    if (!t) return;
    const card = data.cards.find((c) => c.id === t.card);
    detail.setAttribute('heading', t.title);
    ref('detail-amount').textContent = money(t.amount, true);
    ref('detail-category').textContent = t.category;
    ref('detail-when').textContent = `${t.day}, ${t.time}`;
    ref('detail-card').textContent = card ? `${card.name} ·· ${card.last4}` : 'Wallet balance';
    ref('detail-kind').textContent = t.amount < 0 ? 'Money out' : 'Money in';
    void detail.show();
  };
  root.addEventListener('pm-select', (e) => {
    const item = (e.target as HTMLElement).closest<HTMLElement>('[data-id]');
    if (item) open(item.dataset['id']!);
  }, on);

  /* ---- Statements: the transactions as a CSV file ---- */
  const statement = () => {
    const quote = (s: string) => `"${s.replace(/"/g, '""')}"`;
    const lines = ['Day,Time,Description,Category,Amount', ...all.map((t) => [quote(t.day), t.time, quote(t.title), quote(t.category), t.amount.toFixed(2)].join(','))];
    const url = URL.createObjectURL(new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }));
    const link = Object.assign(document.createElement('a'), { href: url, download: 'statement-december.csv' });
    document.body.append(link);
    link.click();
    link.remove();
    // Kept for a minute: Firefox reads a download's blob after the click returns (late on a busy machine), and a
    // URL revoked before then fails the download with an InvalidStateError.
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    toast({ title: 'Statement downloaded', description: `${all.length} transactions.` });
  };

  const actions: Record<string, () => void> = {
    send: () => {
      ref<HTMLFormElement>('send-form').reset();
      for (const f of [to, amount, note]) f.error = '';
      to.value = '';
      amount.value = '';
      note.value = '';
      void send.show();
    },
    'cancel-send': () => void send.close(),
    pay,
    'top-up': () => {
      balance += 100;
      add({ id: `new-${++serial}`, title: 'Top up', category: 'From your bank', day: 'Today', time: 'Just now', amount: 100, card: '', icon: 'plus', tone: 'success' });
      toast({ title: `${money(100)} added`, tone: 'success' });
    },
    request: () => toast({ title: 'Payment link ready', description: 'Send it to anyone: they can pay you without the app.', tone: 'info' }),
    statement,
    clear,
    'close-detail': () => void detail.close(),
    receipt: () => toast({ title: 'Receipt saved to your email' }),
  };
  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    if (button) actions[button.dataset['action']!]?.();
  }, on);

  return () => off.abort();
}
