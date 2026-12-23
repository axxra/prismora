/**
 * Behaviour of the Bags listing: search, facets, sort and pages narrow and order the cards; the filters in use show
 * as tags that remove them; on phones the facets are in a sheet whose button says how many bags it will show; and
 * the loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * With a server, send the `Query` to your API in `apply` instead of calling `query` here.
 */
import type { PmSelect } from '../../components/select';
import type { PmPagination } from '../../components/pagination';
import type { PmFilterBar } from '../../components/filter-bar';
import type { PmDrawer } from '../../components/drawer';
import { type CatalogueData, PRICE, type Query, START, card, loadProducts, query } from './data';
import { closestTarget, keepFocus, part, refs } from '../../utils/dom';
import { request } from '../../utils/request';

type Control = HTMLElement & { value: string; checked?: boolean; values?: string[] };

export function setup(root: HTMLElement, data: CatalogueData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  // The sheet is a top-layer dialog: in an app it may be rendered outside the page root.
  const sheet = root.querySelector('[data-ref="sheet"]') ? ref<PmDrawer>('sheet') : refs(document)<PmDrawer>('sheet');
  const bar = ref<PmFilterBar>('bar');
  const sort = ref<PmSelect>('sort');
  const pages = ref<PmPagination>('pages');
  const region = ref('region');
  const grid = ref('grid');
  let products = data.products;
  let q: Query = { ...START, price: [...START.price] };

  /* ---- Facets: read from and written to one set of controls (the side column, or the sheet) ---- */
  const facet = (box: HTMLElement, name: string) => part<Control>(box, `[data-facet="${name}"]`);
  const read = (box: HTMLElement): Pick<Query, 'types' | 'colours' | 'price' | 'inStock'> => {
    const [lo, hi] = (facet(box, 'price').value || `${PRICE[0]},${PRICE[1]}`).split(',').map(Number);
    return { types: facet(box, 'type').values ?? [], colours: facet(box, 'colour').values ?? [], price: [lo ?? PRICE[0], hi ?? PRICE[1]], inStock: !!facet(box, 'stock').checked };
  };
  const write = (box: HTMLElement, from: Query) => {
    facet(box, 'type').values = from.types;
    facet(box, 'colour').values = from.colours;
    facet(box, 'price').value = from.price.join(',');
    facet(box, 'stock').checked = from.inStock;
  };

  /* ---- The cards: the same markup as the page's own ---- */
  const make = (tag: string, props: Record<string, unknown> = {}, className = '', children: (Node | string)[] = []) => {
    const el = Object.assign(document.createElement(tag), props);
    if (className) el.className = className;
    el.append(...children);
    return el;
  };
  const cardOf = (c: ReturnType<typeof card>) => {
    const art = make('div', {}, 'pm-art', [make('pm-icon', { name: c.icon })]);
    art.dataset['tone'] = c.tone;
    art.setAttribute('role', 'img');
    art.setAttribute('aria-label', `${c.name}, ${c.variant}`);
    const el = make('pm-card', { size: 'sm' }, '', [make('div', {}, 'pm-stack pm-gap-2', [
      art,
      make('h2', {}, 'pm-section-title', [make('a', { href: `/bags/${c.id}`, textContent: c.name })]),
      make('span', { textContent: c.variant }, 'pm-text-sm pm-muted'),
      make('pm-rating', { label: `Rated ${c.rating} of 5`, value: c.rating, readonly: true, size: 'sm' }),
      make('div', {}, 'pm-cluster pm-justify-between', [make('strong', { textContent: c.price }, 'pm-tabular'), make('pm-badge', { tone: c.stockTone, textContent: c.stock })]),
    ])]);
    el.dataset['id'] = c.id;
    return el;
  };

  /* ---- Filters in use: a tag each, which removes it ---- */
  const label = (list: { value: string; label: string }[], v: string) => list.find((o) => o.value === v)?.label ?? v;
  const chips = () => {
    const tags: HTMLElement[] = [];
    const tag = (text: string, remove: string) => { const t = make('pm-tag', { removable: true, size: 'sm', textContent: text }); t.dataset['remove'] = remove; tags.push(t); };
    for (const v of q.types) tag(label(data.types, v), `type:${v}`);
    for (const v of q.colours) tag(label(data.colours, v), `colour:${v}`);
    if (q.price[0] !== PRICE[0] || q.price[1] !== PRICE[1]) tag(`$${q.price[0]} to $${q.price[1]}`, 'price');
    if (q.inStock) tag('In stock', 'stock');
    ref('chips').replaceChildren(...tags);
    ref('chips').hidden = !tags.length;
    return tags.length;
  };

  /* ---- Apply: count, tags, cards, pages and the state ---- */
  const apply = (resetPage = true) => {
    if (resetPage) q.page = 1;
    const result = query(products, q);
    q.page = result.page;
    bar.active = chips();
    ref('count').textContent = result.total === products.length ? `${result.total} bags` : `${result.total} of ${products.length} bags`;
    grid.replaceChildren(...result.items.map(cardOf));
    pages.total = result.total;
    pages.page = result.page;
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = result.total ? 'ready' : 'empty';
  };
  const side = ref('facets');
  side.addEventListener('pm-change', () => { Object.assign(q, read(side)); apply(); }, on);
  bar.addEventListener('pm-search', (e) => { q.search = e.detail.value; apply(); }, on);
  sort.addEventListener('pm-change', () => { q.sort = sort.value || 'popular'; apply(); }, on);
  pages.addEventListener('pm-change', (e) => {
    q.page = e.detail.page;
    apply(false);
    grid.scrollIntoView({ block: 'nearest' });
  }, on);
  const clear = () => {
    const sortBy = q.sort;
    q = { ...START, price: [...START.price], sort: sortBy };
    write(side, q);
    write(sheetFacets, q);
    bar.value = '';
    apply();
    showCount();
  };
  bar.addEventListener('pm-clear', clear, on);
  ref('chips').addEventListener('pm-remove', (e) => {
    const chip = e.target;
    const [kind, value] = ((chip instanceof HTMLElement && chip.dataset['remove']) || '').split(':');
    if (kind === 'type') q.types = q.types.filter((v) => v !== value);
    if (kind === 'colour') q.colours = q.colours.filter((v) => v !== value);
    if (kind === 'price') q.price = [...PRICE];
    if (kind === 'stock') q.inStock = false;
    write(side, q);
    keepFocus(() => apply());
  }, on);

  /* ---- The sheet on phones: starts from the filters in use, counts as you choose, applies on "Show" ---- */
  const sheetFacets = part<HTMLElement>(sheet, '[data-ref="sheet-facets"]');
  const showCount = () => {
    const n = query(products, { ...q, ...read(sheetFacets) }).total;
    const button = part<HTMLElement>(sheet, '[data-ref="apply"]');
    button.textContent = n ? `Show ${n} ${n === 1 ? 'bag' : 'bags'}` : 'No bags match';
  };
  sheet.addEventListener('pm-open', () => { write(sheetFacets, q); showCount(); }, on);
  sheetFacets.addEventListener('pm-change', showCount, on);
  sheetFacets.addEventListener('pm-input', showCount, on);

  /* ---- "Try again" asks for the bags again ---- */
  const retry = async () => {
    const answer = await request(loadProducts, { region, signal: off.signal });
    if (!answer.ok) return;
    products = answer.value;
    apply(false);
  };

  const actions: Record<string, () => void> = {
    clear,
    retry: () => void retry(),
    apply: () => {
      Object.assign(q, read(sheetFacets));
      write(side, q);
      apply();
      void sheet.close();
    },
  };
  const onClick = (e: Event) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    if (button) keepFocus(() => actions[button.dataset['action'] ?? '']?.());
  };
  root.addEventListener('click', onClick, on);
  if (!root.contains(sheet)) sheet.addEventListener('click', onClick, on);

  return () => off.abort();
}
