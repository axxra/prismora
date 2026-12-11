/**
 * Behaviour of the checkout: each step is checked before the next opens, earlier steps can be opened again, the
 * delivery choice changes the total, the card is checked, and paying ends in a confirmation. On a phone in native
 * mode a "Step 2 of 3" header stands in for the step indicator.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, `data-field` and `data-step`.
 * Replace `pay` (in data.ts) with your payment provider.
 */
import { type CheckoutData, pay, totals } from './data';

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

export function setup(root: HTMLElement, data: CheckoutData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const field = (name: string) => root.querySelector<Field>(`[data-field="${name}"]`)!;
  const steps = ref<HTMLElement & { current: number }>('steps');
  const forms = [...root.querySelectorAll<HTMLFormElement>('[data-step]')];
  const delivery = ref<Field>('delivery');
  let step = 0;

  /* ---- "Step 2 of 4": the phone's header in native mode, in place of the step indicator ---- */
  const names = [...steps.querySelectorAll('pm-step')].map((s) => s.getAttribute('label') ?? '');
  const header = (to: number) => {
    ref('step-count').textContent = `Step ${to + 1} of ${names.length}`;
    ref('step-next').textContent = names[to + 1] ? `Next: ${names[to + 1]}` : 'Last step';
    ref<HTMLElement & { value: number }>('step-progress').value = to + 1;
  };

  const go = (to: number) => {
    step = to;
    steps.current = to;
    header(to);
    forms.forEach((form, i) => { form.hidden = i !== to; });
    if (to === 2) {
      const option = data.deliveries.find((d) => d.value === (delivery.value || data.choice));
      ref('to-name').textContent = field('name').value.trim();
      ref('to-address').textContent = [field('address').value, field('city').value, field('postcode').value].map((v) => v.trim()).join(', ');
      ref('to-delivery').textContent = `${option?.label ?? ''} delivery`;
    }
    forms[to]?.querySelector<Field>('[data-field], [data-ref="delivery"]')?.focus();
  };

  /* ---- The checks of each step ---- */
  const required = (name: string, message: string) => { const f = field(name); f.error = f.value.trim() ? '' : message; return f; };
  const checks: (() => Field | undefined)[] = [
    () => {
      const email = field('email');
      email.error = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.value.trim()) ? '' : 'Enter a full email address.';
      const all = [email, required('name', 'Enter your name.'), required('address', 'Enter the street and number.'), required('city', 'Enter the city.'), required('postcode', 'Enter the postcode.')];
      return all.find((f) => f.error);
    },
    () => undefined,
    () => {
      const number = field('card-number');
      const exp = field('card-exp');
      const code = field('card-code');
      const [month, year] = exp.value.split('/').map(Number);
      const now = new Date();
      const expired = !month || month > 12 || year === undefined || 2000 + year < now.getFullYear() || (2000 + year === now.getFullYear() && month < now.getMonth() + 1);
      number.error = validCard(number.value.replace(/\D/g, '')) ? '' : 'This card number is not valid. Check the digits.';
      exp.error = !/^\d\d\/\d\d$/.test(exp.value) ? 'Enter the month and year, like 08/29.' : expired ? 'This card has expired.' : '';
      code.error = /^\d{3}$/.test(code.value) ? '' : 'Enter the 3 digits on the back.';
      return [required('card-name', 'Enter the name on the card.'), number, exp, code].find((f) => f.error);
    },
  ];
  forms.forEach((form, i) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const wrong = checks[i]!();
    if (wrong) { wrong.focus(); return; }
    if (i < 2) { go(i + 1); return; }
    const button = ref<HTMLElement & { loading: boolean }>('pay');
    button.loading = true;
    const { order } = await pay();
    if (off.signal.aborted) return;
    button.loading = false;
    ref('flow').hidden = true;
    (ref('done') as HTMLElement & { description?: string }).description = `Order ${order}. A receipt is on its way to ${field('email').value.trim()}.`;
    ref('done').hidden = false;
    (ref('cart-count') as HTMLElement & { count: number }).count = 0;
  }, on));
  root.addEventListener('pm-input', (e) => { const f = (e.target as Element).closest<Field>('[data-field]'); if (f?.error) f.error = ''; }, on);

  /* ---- Delivery changes the total ---- */
  delivery.addEventListener('pm-change', () => {
    const sum = totals(delivery.value || data.choice);
    ref('shipping').textContent = sum.delivery;
    ref('total').textContent = sum.total;
    ref('pay-total').textContent = sum.total;
  }, on);

  /* ---- Going back: the Back buttons, "Change", and a finished step in the bar ---- */
  steps.addEventListener('pm-change', (e) => {
    const index = (e as CustomEvent<{ index: number }>).detail.index;
    if (index < step) go(index);
    else steps.current = step;
  }, on);
  root.addEventListener('click', (e) => {
    const action = (e.target as Element).closest<HTMLElement>('[data-action]')?.dataset['action'];
    if (action === 'back') go(Math.max(0, step - 1));
    if (action === 'edit') go(0);
  }, on);

  return () => off.abort();
}
