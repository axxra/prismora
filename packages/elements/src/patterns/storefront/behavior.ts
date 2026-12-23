/**
 * Behaviour of the store home: the featured products are filtered by department, "Add" raises the cart count in
 * the header (with undo), products can be saved, and the newsletter form checks the address and confirms in place.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real store, adding to the cart is a request to your server too.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmSegmented } from '../../components/segmented';
import type { PmResult } from '../../components/result';
import type { PmInput } from '../../components/input';
import type { PmButton } from '../../components/button';
import { toast } from '../../toast';
import { type StorefrontData, subscribe } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';

export function setup(root: HTMLElement, data: StorefrontData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const counter = ref<HTMLElement & { count: number }>('cart-count');
  let inCart = data.cart;

  /* ---- Featured products: the department switch shows that department's cards ---- */
  const filter = ref<PmSegmented>('filter');
  filter.addEventListener('pm-change', () => {
    const want = filter.value || 'all';
    for (const card of ref('featured').querySelectorAll<HTMLElement>('[data-department]')) card.hidden = want !== 'all' && card.dataset['department'] !== want;
  }, on);

  /* ---- Cart: "Add" puts one in the cart; the toast takes it back ---- */
  const add = (id: string) => {
    const item = data.products.find((p) => p.id === id);
    if (!item) return;
    inCart += 1;
    counter.count = inCart;
    toast({
      title: 'Added to the cart',
      description: `${item.name}, ${item.variant}`,
      tone: 'success',
      action: { label: 'Undo', onClick: () => { inCart -= 1; counter.count = inCart; } },
    });
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (!button) return;
    if (button.dataset['action'] === 'add') add(button.dataset['id'] ?? '');
    if (button.dataset['action'] === 'again') again();
  }, on);

  /* ---- Saved products ---- */
  root.addEventListener('pm-change', (e) => {
    const toggle = closestTarget<HTMLElement & { pressed: boolean }>(e, '[data-save]');
    if (!toggle) return;
    const item = data.products.find((p) => p.id === toggle.dataset['save']);
    toast({ title: toggle.pressed ? 'Saved for later' : 'Removed from saved', description: item?.name, id: 'saved' });
  }, on);

  /* ---- Newsletter ---- */
  const form = ref<HTMLFormElement>('signup');
  const email = ref<PmInput>('email');
  const done = ref<PmResult>('done');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    if (!isEmailAddress(address)) {
      email.error = address ? 'Enter a full email address, like you@example.com.' : 'Enter your email address.';
      email.focus();
      return;
    }
    email.error = '';
    const sent = await request(() => subscribe(address), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!sent.ok) return;
    done.description = `Your code for 10% off is on its way to ${address}.`;
    keepFocus(() => { form.hidden = true; done.hidden = false; }, () => done);
  }, on);
  email.addEventListener('pm-input', () => { if (email.error) email.error = ''; }, on);
  const again = () => {
    done.hidden = true;
    form.hidden = false;
    email.value = '';
    email.focus();
  };

  return () => off.abort();
}
