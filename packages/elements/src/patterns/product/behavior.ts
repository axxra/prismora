/**
 * Behaviour of the product page: price, stock and the quantity limit follow the colour and size; adding to the
 * cart raises the count in the header (with undo); the product can be saved; reviews are filtered and written.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * In a real store, adding to the cart and publishing a review are requests to your server.
 */
import type { PmToggle } from '../../components/toggle-group';
import type { PmTextarea } from '../../components/textarea';
import type { PmSegmented } from '../../components/segmented';
import type { PmRating } from '../../components/rating';
import type { PmNumberInput } from '../../components/number-input';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmButton } from '../../components/button';
import type { PmBadge } from '../../components/badge';
import type { PmDialog } from '../../components/dialog';
import type { PmTabs } from '../../components/tabs';
import { toast } from '../../toast';
import { type ProductData, type Review, inStock, summary } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { optionOf } from '../../utils/collection';

export function setup(root: HTMLElement, data: ProductData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const colour = ref<PmSegmented>('colour');
  const size = ref<PmSegmented>('size');
  const quantity = ref<PmNumberInput>('quantity');
  const add = ref<PmButton>('add');
  const counter = ref<HTMLElement & { count: number }>('cart-count');
  let inCart = data.cart;
  let all: Review[] = [...data.reviews];

  /* ---- The choice: price, stock, quantity limit and the colour of the photos ---- */
  const choose = () => {
    const c = optionOf(data.colours, colour.value);
    const s = optionOf(data.sizes, size.value, 1);
    const left = inStock(c.value, s.value);
    ref('price').textContent = `$${s.price}`;
    ref('fits').textContent = s.fits;
    Object.assign(ref<PmBadge>('stock'), left === 0 ? { tone: 'danger', textContent: 'Out of stock' } : left <= 5 ? { tone: 'warning', textContent: `Only ${left} left` } : { tone: 'success', textContent: 'In stock' });
    quantity.max = Math.max(1, Math.min(10, left));
    if (Number(quantity.value) > quantity.max) quantity.value = `${quantity.max}`;
    add.disabled = left === 0;
    add.textContent = left === 0 ? 'Sold out' : 'Add to cart';
    for (const art of root.querySelectorAll<HTMLElement>('[data-ref="photos"] .pm-art')) art.dataset['tone'] = c.tone;
    return { c, s, left };
  };
  colour.addEventListener('pm-change', choose, on);
  size.addEventListener('pm-change', choose, on);

  /* ---- Cart ---- */
  ref<HTMLFormElement>('form').addEventListener('submit', (e) => {
    e.preventDefault();
    const { c, s, left } = choose();
    if (!left) return;
    const count = Math.max(1, Math.min(quantity.max ?? Number.POSITIVE_INFINITY, Math.round(Number(quantity.value)) || 1));
    inCart += count;
    counter.count = inCart;
    toast({
      title: 'Added to the cart',
      description: `${count} × ${data.name}, ${c.label}, ${s.label}`,
      tone: 'success',
      action: { label: 'Undo', onClick: () => { inCart -= count; counter.count = inCart; } },
    });
  }, on);
  const saved = ref<PmToggle>('save');
  saved.addEventListener('pm-change', () => toast({ title: saved.pressed ? 'Saved for later' : 'Removed from saved', id: 'saved' }), on);

  /* ---- Reviews: filter, and the summary follows new reviews ---- */
  const filter = ref<PmSegmented>('filter');
  const list = ref('reviews');
  const showReviews = () => {
    const want = filter.value || 'all';
    let shown = 0;
    for (const card of list.querySelectorAll<HTMLElement>('[data-rating]')) {
      const rating = Number(card.dataset['rating']);
      card.hidden = !(want === 'all' || (want === 'low' ? rating <= 3 : rating === Number(want)));
      if (!card.hidden) shown++;
    }
    ref<PmEmptyState>('no-reviews').hidden = shown > 0;
    const now = summary(all);
    ref<PmRating>('average').value = now.average;
    ref('review-text').textContent = now.text;
  };
  filter.addEventListener('pm-change', showReviews, on);
  ref('review-text').addEventListener('click', (e) => { e.preventDefault(); ref<PmTabs>('tabs').select(1, true); }, on);

  const dialog = ref<PmDialog>('review-dialog');
  const make = (tag: string, props: Record<string, unknown> = {}, className = '', children: (Node | string)[] = []) => {
    const el = Object.assign(document.createElement(tag), props);
    if (className) el.className = className;
    el.append(...children);
    return el;
  };
  const publish = () => {
    const rating = ref<PmRating>('new-rating');
    const name = ref<PmInput>('new-name');
    const title = ref<PmInput>('new-title');
    const text = ref<PmTextarea>('new-text');
    rating.error = Number(rating.value) > 0 ? '' : 'Choose a rating.';
    name.error = name.value.trim() ? '' : 'Enter your name.';
    title.error = title.value.trim() ? '' : 'Add a title.';
    text.error = text.value.trim().length >= 10 ? '' : 'Write at least a sentence.';
    const wrong = [rating, name, title, text].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const review: Review = { name: name.value.trim(), rating: Number(rating.value), date: 'Just now', title: title.value.trim(), text: text.value.trim() };
    all = [review, ...all];
    const card = make('pm-card', { size: 'sm' }, '', [make('div', {}, 'pm-stack pm-gap-2', [
      make('div', {}, 'pm-cluster', [
        make('pm-rating', { label: `Rating by ${review.name}`, value: review.rating, readonly: true, size: 'sm' }),
        make('span', {}, 'pm-spacer'),
        make('span', { textContent: review.date }, 'pm-text-xs pm-muted'),
      ]),
      make('strong', { textContent: review.title }),
      make('p', { textContent: review.text }, 'pm-text-sm pm-muted'),
      make('span', { textContent: review.name }, 'pm-text-sm'),
    ])]);
    card.dataset['rating'] = `${review.rating}`;
    list.prepend(card);
    void dialog.close();
    filter.value = 'all';
    showReviews();
    toast({ title: 'Your review is published', description: 'Thank you.', tone: 'success' });
  };
  ref<HTMLFormElement>('review-form').addEventListener('submit', (e) => { e.preventDefault(); publish(); }, on);

  const actions: Record<string, () => void> = {
    write: () => {
      ref<HTMLFormElement>('review-form').reset();
      for (const name of ['new-rating', 'new-name', 'new-title', 'new-text']) ref<PmRating | PmInput | PmTextarea>(name).error = '';
      void dialog.show();
    },
    'cancel-review': () => void dialog.close(),
    'send-review': publish,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  }, on);

  return () => off.abort();
}
