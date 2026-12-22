/**
 * Behaviour of the pricing page: the billing period and the team size recalculate the price, unit and total of
 * every plan; on a phone in native mode the plans are a lane that opens on the most popular one. Everything else on
 * the page (menu, comparison, questions) works by itself.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, plan cards by `data-plan`.
 */
import type { PmSlider } from '../../components/slider';
import type { PmSegmented } from '../../components/segmented';
import { PERIODS, type PricingData, plans, quote } from './data';
import { part, refs } from '../../utils/dom';
import { isOneOf } from '../../utils/validate';

export function setup(root: HTMLElement, data: PricingData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const period = ref<PmSegmented>('period');
  const seats = ref<PmSlider>('seats');

  const show = () => {
    const count = Math.max(1, Number(seats.value) || Number(data.seats));
    for (const plan of plans) {
      const card = root.querySelector(`[data-plan="${plan.id}"]`);
      if (!card) continue;
      const every = period.value || data.period;
      const q = quote(plan, isOneOf(PERIODS, every) ? every : data.period, count);
      part(card, '[data-price]').textContent = q.price;
      part(card, '[data-unit]').textContent = q.unit;
      part(card, '[data-total]').textContent = q.total;
    }
  };
  /* ---- Plans as a lane (phones in native mode): it opens on the most popular plan, in the middle ---- */
  const lane = ref('plans');
  const popular = plans.find((p) => p.popular);
  const card = popular && lane.querySelector<HTMLElement>(`[data-plan="${popular.id}"]`);
  if (card) {
    // A phone layout can be enabled after setup. Centre once on entering
    // the lane, then preserve the reader's own choice as its cards resize.
    let scrolling = false;
    const observer = new ResizeObserver(() => {
      const wasScrolling = scrolling;
      scrolling = lane.scrollWidth > lane.clientWidth;
      if (!scrolling || wasScrolling) return;
      const box = card.getBoundingClientRect();
      const view = lane.getBoundingClientRect();
      lane.scrollBy({ left: box.left + box.width / 2 - (view.left + view.width / 2), behavior: 'instant' });
    });
    observer.observe(lane);
    observer.observe(card);
    off.signal.addEventListener('abort', () => observer.disconnect(), { once: true });
  }

  period.addEventListener('pm-change', show, on);
  seats.addEventListener('pm-input', show, on);
  seats.addEventListener('pm-change', show, on);

  return () => off.abort();
}
