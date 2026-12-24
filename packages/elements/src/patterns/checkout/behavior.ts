/**
 * Behaviour of the checkout: each step is checked before the next opens, earlier steps can be opened again, the
 * delivery choice changes the total, the card is checked, and paying ends in a confirmation. On a phone in native
 * mode a "Step 2 of 3" header stands in for the step indicator.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, `data-field` and `data-step`.
 * Replace `pay` (in data.ts) with your payment provider.
 */
import type { PmIndicator } from '../../components/indicator';
import type { PmStep, PmSteps } from '../../components/steps';
import type { PmResult } from '../../components/result';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmProgress } from '../../components/progress';
import type { PmCheckbox } from '../../components/checkbox';
import type { PmButton } from '../../components/button';
import { type CheckoutData, pay, totals } from './data';
import { isCardNumber, isEmailAddress } from '../../utils/validate';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';
import { request } from '../../utils/request';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: CheckoutData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const field = (name: string) => part<Field>(root, `[data-field="${name}"]`);
  const steps = ref<PmSteps>('steps');
  const forms = [...root.querySelectorAll<HTMLFormElement>('[data-step]')];
  const delivery = ref<PmRadioGroup>('delivery');
  let step = 0;

  /* ---- "Step 2 of 4": the phone's header in native mode, in place of the step indicator ---- */
  const header = (to: number) => {
    const items = steps.querySelectorAll<PmStep>('pm-step');
    const next = items[to + 1]?.label;
    ref('step-count').textContent = `Step ${to + 1} of ${items.length}`;
    ref('step-next').textContent = next ? `Next: ${next}` : 'Last step';
    ref<PmProgress>('step-progress').value = to + 1;
  };

  const go = (to: number) => {
    step = to;
    steps.current = to;
    header(to);
    forms.forEach((form, i) => { form.hidden = i !== to; });
    if (to === 2) {
      const option = data.deliveries.find((d) => d.value === (delivery.value || data.choice));
      ref('to-name').textContent = field('name').value.trim();
      const country = data.countries.find((c) => c.value === (field('country').value || data.country));
      ref('to-address').textContent = [field('address').value, field('city').value, field('postcode').value, country?.label ?? ''].map((v) => v.trim()).filter(Boolean).join(', ');
      ref('to-delivery').textContent = option ? `${option.label} · ${option.description}` : '';
    }
    forms[to]?.querySelector<Field>('[data-field], [data-ref="delivery"]')?.focus();
  };

  /* ---- The checks of each step ---- */
  const required = (name: string, message: string) => { const f = field(name); f.error = f.value.trim() ? '' : message; return f; };
  const checks: (() => Field | undefined)[] = [
    () => {
      const email = field('email');
      email.error = isEmailAddress(email.value.trim()) ? '' : 'Enter a full email address.';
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
      const digits = number.value.replace(/\D/g, '');
      const amex = /^3[47]/.test(digits);
      number.error = isCardNumber(digits) ? '' : 'This card number is not valid. Check the digits.';
      exp.error = !/^\d\d\/\d\d$/.test(exp.value) ? 'Enter the month and year, like 08/29.' : expired ? 'This card has expired.' : '';
      code.error = code.value.length === (amex ? 4 : 3) ? '' : `Enter the ${amex ? '4 digits on the front' : '3 digits on the back'}.`;
      return [required('card-name', 'Enter the name on the card.'), number, exp, code].find((f) => f.error);
    },
  ];
  forms.forEach((form, i) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const wrong = checks[i]?.();
    if (wrong) { wrong.focus(); return; }
    if (i < 2) { go(i + 1); return; }
    const text = (name: string) => field(name).value.trim();
    const order = { email: text('email'), name: text('name'), address: text('address'), city: text('city'), postcode: text('postcode'), country: field('country').value || data.country, delivery: delivery.value || data.choice, neighbour: ref<PmCheckbox>('neighbour').checked };
    const paid = await request(() => pay(order), { button: ref<PmButton>('pay'), failed: ref('failed'), signal: off.signal });
    if (!paid.ok) return;
    const done = ref<PmResult>('done');
    done.description = `Order ${paid.value.order}. A receipt is on its way to ${order.email}.`;
    keepFocus(() => { ref('flow').hidden = true; done.hidden = false; }, () => done);
    ref<PmIndicator>('cart-count').count = 0;
  }, on));
  root.addEventListener('pm-input', (e) => { const f = closestTarget<Field>(e, '[data-field]'); if (f?.error) f.error = ''; }, on);

  /* ---- Delivery changes the total ---- */
  delivery.addEventListener('pm-change', () => {
    const sum = totals(delivery.value || data.choice);
    ref('shipping').textContent = sum.delivery;
    ref('total').textContent = sum.total;
    ref('pay-total').textContent = sum.total;
  }, on);

  /* ---- Going back: the Back buttons, "Change", and a finished step in the bar ---- */
  steps.addEventListener('pm-change', (e) => {
    const index = e.detail.index;
    if (index < step) go(index);
    else steps.current = step;
  }, on);
  root.addEventListener('click', (e) => {
    const action = closestTarget<HTMLElement>(e, '[data-action]')?.dataset['action'];
    if (action === 'back') go(Math.max(0, step - 1));
    if (action === 'edit') go(0);
  }, on);

  return () => off.abort();
}
