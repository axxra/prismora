/**
 * Behaviour of the food order screen: dishes go into the order from the menu, the order sheet changes quantities
 * and shows the totals, delivery or pick-up changes the fee and the time, the section switch jumps through the menu,
 * search narrows it, and placing the order checks the smallest order first.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`, dishes by
 * `data-dish`. In a real app the order is a request to your server, which answers with the totals and the time.
 */
import type { PmTextarea } from '../../components/textarea';
import type { PmSegmented } from '../../components/segmented';
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmIndicator } from '../../components/indicator';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmButton } from '../../components/button';
import type { PmAlert } from '../../components/alert';
import type { PmDrawer } from '../../components/drawer';
import { toast } from '../../toast';
import { closestTarget, keepFocus, part, prefersReducedMotion, refs } from '../../utils/dom';
import { request } from '../../utils/request';
import { type FoodData, dishById, fees, money, reload, totals } from './data';

type Field = HTMLElement & { value: string };

export function setup(root: HTMLElement, data: FoodData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const cart = new Map<string, number>();
  const sheet = ref<PmDrawer>('cart');
  const lines = ref<PmList>('lines');
  const region = ref('region');
  const mode = () => ref<PmSegmented>('mode').value || data.mode;
  const make = (tag: string, props: Record<string, unknown> = {}, className = '', children: (Node | string)[] = []) => {
    const el = Object.assign(document.createElement(tag), props);
    if (className) el.className = className;
    el.append(...children);
    return el;
  };

  /* ---- The order: the count on each dish, the cart button, the pinned bar and the sheet follow the quantities ---- */
  const paint = () => {
    const sum = totals(cart, mode());
    for (const badge of root.querySelectorAll<HTMLElement & { count: number }>('[data-count]')) badge.count = cart.get(badge.dataset['count'] ?? '') ?? 0;
    ref<PmIndicator>('cart-count').count = sum.items;
    ref('cart-bar').hidden = sum.items === 0;
    ref('bar-text').textContent = `View order · ${sum.itemsText} · ${sum.total}`;
    ref('subtotal').textContent = sum.subtotal;
    ref('delivery').textContent = sum.delivery;
    ref('service').textContent = sum.service;
    ref('total').textContent = sum.total;
    ref('sheet-total').textContent = sum.total;
    ref<PmAlert>('short').hidden = !sum.short;
    ref('short-text').textContent = sum.short ? `Add ${sum.short} more to reach the smallest order of ${money(fees.minimum)}.` : '';
    ref('cart-full').hidden = sum.items === 0;
    ref<PmEmptyState>('cart-empty').hidden = sum.items > 0;
    ref<PmButton>('checkout').disabled = sum.items === 0;
    // One row per dish in the order; a row whose dish left the order goes.
    for (const row of lines.querySelectorAll<HTMLElement>('[data-line]')) if (!cart.has(row.dataset['line'] ?? '')) row.remove();
    for (const [id, quantity] of cart) {
      const dish = dishById(id);
      if (!dish) continue;
      let row = lines.querySelector<HTMLElement>(`[data-line="${id}"]`);
      if (!row) {
        const input = make('pm-number-input', { label: `Quantity of ${dish.name}`, hideLabel: true, size: 'sm', min: 0, max: 20 });
        input.dataset['quantity'] = id;
        row = make('pm-list-item', { heading: dish.name, description: `${money(dish.price)} each` }, '', [
          make('div', { slot: 'end' }, 'pm-cluster pm-gap-2', [input, make('strong', {}, 'pm-tabular')]),
        ]);
        row.dataset['line'] = id;
        lines.append(row);
      }
      const input = part<Field>(row, '[data-quantity]');
      if (input.value !== `${quantity}`) input.value = `${quantity}`;
      part(row, 'strong').textContent = money(dish.price * quantity);
    }
  };
  const add = (id: string, by: number) => {
    const next = Math.max(0, Math.min(20, (cart.get(id) ?? 0) + by));
    if (next) cart.set(id, next);
    else cart.delete(id);
    paint();
  };
  // A quantity of 0 in the sheet takes the dish out of the order.
  lines.addEventListener('pm-change', (e) => {
    const input = closestTarget<Field>(e, '[data-quantity]');
    if (!input) return;
    const id = input.dataset['quantity'] ?? '';
    const quantity = Math.max(0, Math.min(20, Math.round(Number(input.value)) || 0));
    if (quantity) cart.set(id, quantity);
    else cart.delete(id);
    keepFocus(paint);
  }, on);

  /* ---- Delivery or pick-up: the fee and the time follow ---- */
  ref<PmSegmented>('mode').addEventListener('pm-change', () => {
    ref('eta').textContent = mode() === 'pickup' ? `Ready in ${fees.pickupTime}` : fees.deliveryTime;
    paint();
  }, on);

  /* ---- The section switch jumps to its part of the menu ---- */
  const jump = ref<PmSegmented>('jump');
  jump.addEventListener('pm-change', () => {
    root.querySelector(`[data-section="${jump.value}"]`)?.scrollIntoView({ behavior: prefersReducedMotion() ? 'auto' : 'smooth', block: 'start' });
  }, on);

  /* ---- Search narrows the menu; nothing found is the empty state ---- */
  const search = ref<PmInput>('search');
  const narrow = () => {
    const words = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const section of root.querySelectorAll<HTMLElement>('[data-section]')) {
      let inSection = 0;
      for (const item of section.querySelectorAll<HTMLElement>('[data-dish]')) {
        const dish = dishById(item.dataset['dish'] ?? '');
        if (!dish) continue;
        const text = `${dish.name} ${dish.description} ${dish.note} ${section.dataset['title']}`.toLowerCase();
        item.hidden = !words.every((w) => text.includes(w));
        if (!item.hidden) inSection++;
      }
      section.hidden = inSection === 0;
      shown += inSection;
    }
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = shown ? 'ready' : 'empty';
  };
  search.addEventListener('pm-input', narrow, on);
  search.addEventListener('pm-clear', narrow, on);

  /* ---- Placing the order ---- */
  const checkout = async () => {
    const sum = totals(cart, mode());
    if (!sum.items) return;
    if (sum.short) {
      ref<PmAlert>('short').hidden = false;
      return;
    }
    const time = mode() === 'pickup' ? `Ready to collect in ${fees.pickupTime}` : `Arriving in ${fees.deliveryTime}`;
    // The bar with "View order" gets the focus back, then it goes with the order.
    await sheet.close();
    cart.clear();
    ref<PmTextarea>('note').value = '';
    keepFocus(paint);
    toast({ title: 'Order placed', description: `${sum.itemsText}, ${sum.total}. ${time}.`, tone: 'success' });
  };

  const retry = async () => { if ((await request(reload, { region, signal: off.signal })).ok) narrow(); };

  const actions: Record<string, (button: HTMLElement) => void | Promise<void>> = {
    add: (button) => add(button.dataset['id'] ?? '', 1),
    'open-cart': () => void sheet.show(),
    'close-cart': () => void sheet.close(),
    checkout,
    'clear-search': () => { search.value = ''; narrow(); search.focus(); },
    retry: () => void retry(),
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button && root.contains(button)) keepFocus(() => actions[button.dataset['action'] ?? '']?.(button));
  }, on);

  paint();
  return () => off.abort();
}
