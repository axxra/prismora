/**
 * Behaviour of the cart: quantities, remove with undo, save for later and back, delivery, a discount code, and the
 * totals and the count in the header that follow all of it.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`, lines by `data-id`.
 * In a real store each change is a request to your server, which answers with the new totals.
 */
import type { PmIndicator } from '../../components/indicator';
import type { PmTag } from '../../components/tag';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmProgress } from '../../components/progress';
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmCard } from '../../components/card';
import type { PmButton } from '../../components/button';
import { toast } from '../../toast';
import { type CartData, codes, money, totals } from './data';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';

type Field = HTMLElement & { value: string; error?: string };
type Place = 'cart' | 'saved' | 'gone';

export function setup(root: HTMLElement, data: CartData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const list = ref<PmList>('lines');
  const saved = ref<PmList>('saved');
  const row = (id: string) => part<HTMLElement>(list, `[data-id="${id}"]`);
  const state: (CartData['lines'][number] & { place: Place })[] = data.lines.map((line) => ({ ...line, place: 'cart' }));
  let code = '';

  /* ---- Everything on the page follows the lines, the delivery and the code ---- */
  const paint = () => {
    const inCart = state.filter((line) => line.place === 'cart');
    const sum = totals(inCart, ref<PmRadioGroup>('delivery').value || data.choice, code);
    for (const line of state) {
      const el = row(line.id);
      el.hidden = line.place !== 'cart';
      part<HTMLElement>(el, '[data-total]').textContent = money(line.price * line.quantity);
    }
    ref('count').textContent = sum.itemsText;
    ref<PmIndicator>('cart-count').count = sum.items;
    ref('subtotal').textContent = sum.subtotal;
    ref('discount').textContent = sum.discount;
    ref('discount-row').hidden = !sum.discount;
    ref('shipping').textContent = sum.delivery;
    ref('total').textContent = sum.total;
    ref<PmProgress>('progress').value = sum.progress;
    ref('missing').textContent = sum.missing;
    ref('content').hidden = inCart.length === 0 && !state.some((line) => line.place === 'saved');
    ref<PmEmptyState>('empty').hidden = !ref('content').hidden;
    ref<PmButton>('checkout').disabled = inCart.length === 0;
    ref<PmCard>('saved-card').hidden = !state.some((line) => line.place === 'saved');
  };

  /* ---- Quantities ---- */
  list.addEventListener('pm-change', (e) => {
    const input = closestTarget<Field>(e, '[data-quantity]');
    const line = state.find((l) => l.id === input?.closest<HTMLElement>('[data-id]')?.dataset['id']);
    if (!input || !line) return;
    line.quantity = Math.max(1, Math.min(line.max, Math.round(Number(input.value)) || 1));
    if (`${line.quantity}` !== input.value) input.value = `${line.quantity}`;
    paint();
  }, on);
  ref<PmRadioGroup>('delivery').addEventListener('pm-change', paint, on);

  /* ---- Discount code ---- */
  const field = ref<PmInput>('code');
  ref<HTMLFormElement>('code-form').addEventListener('submit', (e) => {
    e.preventDefault();
    const typed = field.value.trim().toUpperCase();
    field.error = !typed ? 'Enter a code.' : codes[typed] ? '' : `"${typed}" is not a valid code.`;
    if (field.error) { field.focus(); return; }
    code = typed;
    field.value = '';
    ref<PmTag>('applied-tag').textContent = `${code}: ${Math.round((codes[code] ?? 0) * 100)}% off`;
    ref('applied').hidden = false;
    paint();
  }, on);
  field.addEventListener('pm-input', () => { if (field.error) field.error = ''; }, on);
  ref<PmTag>('applied-tag').addEventListener('pm-remove', (e) => {
    e.preventDefault();
    code = '';
    keepFocus(() => { ref('applied').hidden = true; paint(); }, () => field);
  }, on);

  /* ---- Remove (with undo), save for later and move back ---- */
  const actions: Record<string, (id: string) => void> = {
    remove: (id) => {
      const line = state.find((l) => l.id === id);
      if (!line) return;
      // Undo puts it back where it was: in the cart or among the saved ones.
      const undo = line.place === 'saved' ? 'save' : 'restore';
      line.place = 'gone';
      saved.querySelector(`[data-id="${id}"]`)?.remove();
      paint();
      toast({ title: `${line.name} removed`, action: { label: 'Undo', onClick: () => actions[undo]?.(id) }, duration: 6000, id: `removed-${id}` });
    },
    save: (id) => {
      const line = state.find((l) => l.id === id);
      if (!line) return;
      line.place = 'saved';
      const item = Object.assign(document.createElement('pm-list-item'), { heading: line.name, description: `${line.variant} · ${money(line.price)}` });
      item.dataset['id'] = id;
      for (const [action, label, variant] of [['restore', 'Move to cart', 'outline'], ['remove', 'Remove', 'ghost']] as const) {
        const button = Object.assign(document.createElement('pm-button'), { size: 'sm', variant, tone: 'neutral', textContent: label });
        button.slot = 'end';
        button.dataset['action'] = action;
        item.append(button);
      }
      saved.append(item);
      paint();
    },
    restore: (id) => {
      const line = state.find((l) => l.id === id);
      if (line) line.place = 'cart';
      saved.querySelector(`[data-id="${id}"]`)?.remove();
      paint();
    },
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const id = button?.closest<HTMLElement>('[data-id]')?.dataset['id'];
    if (button && id) keepFocus(() => actions[button.dataset['action'] ?? '']?.(id));
  }, on);

  return () => off.abort();
}
