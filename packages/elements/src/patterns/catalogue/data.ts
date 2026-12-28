/**
 * Sample catalogue of the Bags listing. Replace `products` with what your store returns, `loadProducts` with the request
 * that brings them again, and `types`, `colours` and `sorts` with your own facets. The first page is worked out here by
 * `query`, the same function the behaviour runs on every change; the page reads nothing else.
 * Replace the `.pm-art` placeholders in the cards with your photos.
 */
import { formatCurrency } from '../../utils/format';

export interface Product {
  id: string;
  name: string;
  type: string;
  colour: string;
  price: number;
  rating: number;
  /** Pieces in stock; 0 is sold out. */
  stock: number;
  /** Lower is more popular. */
  rank: number;
  /** When it arrived, as a day (YYYY-MM-DD): "Newest" sorts by it. */
  added: string;
  icon: string;
}

export const types = [
  { value: 'backpack', label: 'Backpacks', icon: 'backpack' },
  { value: 'tote', label: 'Totes', icon: 'shopping-bag' },
  { value: 'duffel', label: 'Duffels', icon: 'luggage' },
  { value: 'brief', label: 'Briefs', icon: 'briefcase' },
];
export const colours = [
  { value: 'violet', label: 'Violet', tone: 'accent' },
  { value: 'teal', label: 'Teal', tone: 'info' },
  { value: 'sand', label: 'Sand', tone: 'warning' },
  { value: 'olive', label: 'Olive', tone: 'success' },
  { value: 'charcoal', label: 'Charcoal', tone: 'neutral' },
];
export const sorts = [
  { value: 'popular', label: 'Most popular' },
  { value: 'new', label: 'Newest' },
  { value: 'price-up', label: 'Price, low to high' },
  { value: 'price-down', label: 'Price, high to low' },
  { value: 'rating', label: 'Best rated' },
];
/** The price slider's ends, in dollars. */
export const PRICE: [number, number] = [0, 300];
/** Cards on a page. */
export const PAGE_SIZE = 12;

const p = (id: string, name: string, type: string, colour: string, price: number, rating: number, stock: number, rank: number, added: string): Product =>
  ({ id, name, type, colour, price, rating, stock, rank, added, icon: types.find((t) => t.value === type)?.icon ?? 'package' });

export const products: Product[] = [
  p('field-backpack-violet', 'Field backpack', 'backpack', 'violet', 129, 4, 25, 1, '2026-09-02'),
  p('market-tote-sand', 'Market tote', 'tote', 'sand', 59, 4.7, 40, 2, '2026-06-14'),
  p('weekender-olive', 'Weekender duffel', 'duffel', 'olive', 179, 4.8, 6, 3, '2026-11-20'),
  p('commuter-brief-teal', 'Commuter brief', 'brief', 'teal', 149, 4.4, 12, 4, '2026-08-08'),
  p('field-backpack-teal', 'Field backpack', 'backpack', 'teal', 129, 4, 2, 5, '2026-09-02'),
  p('roll-top-charcoal', 'Roll-top backpack', 'backpack', 'charcoal', 159, 4.6, 18, 6, '2026-10-30'),
  p('city-tote-violet', 'City tote', 'tote', 'violet', 79, 4.2, 30, 7, '2026-11-05'),
  p('cabin-duffel-sand', 'Cabin duffel', 'duffel', 'sand', 139, 4.5, 0, 8, '2026-07-19'),
  p('slim-brief-charcoal', 'Slim brief', 'brief', 'charcoal', 119, 4.1, 9, 9, '2026-05-27'),
  p('day-pack-olive', 'Day pack', 'backpack', 'olive', 89, 4.3, 22, 10, '2026-11-28'),
  p('canvas-tote-teal', 'Canvas tote', 'tote', 'teal', 45, 4.0, 50, 11, '2026-04-03'),
  p('trail-backpack-sand', 'Trail backpack', 'backpack', 'sand', 199, 4.9, 4, 12, '2026-12-01'),
  p('gym-duffel-charcoal', 'Gym duffel', 'duffel', 'charcoal', 99, 4.2, 15, 13, '2026-03-12'),
  p('work-brief-violet', 'Work brief', 'brief', 'violet', 169, 4.7, 0, 14, '2026-10-02'),
  p('shopper-olive', 'Folding shopper', 'tote', 'olive', 29, 3.9, 60, 15, '2026-02-20'),
  p('expedition-teal', 'Expedition duffel', 'duffel', 'teal', 249, 4.8, 3, 16, '2026-11-12'),
  p('mini-backpack-violet', 'Mini backpack', 'backpack', 'violet', 75, 4.4, 28, 17, '2026-08-25'),
  p('laptop-brief-sand', 'Laptop brief', 'brief', 'sand', 139, 4.3, 11, 18, '2026-06-30'),
];

/** The products again, after a moment. In your app ask your store's API, and throw when no answer comes: the page says so and offers another try. */
export function loadProducts(): Promise<Product[]> {
  return new Promise((resolve) => setTimeout(() => resolve(products), 700));
}

/** What the shopper has chosen. */
export interface Query { search: string; types: string[]; colours: string[]; price: [number, number]; inStock: boolean; sort: string; page: number }
export const START: Query = { search: '', types: [], colours: [], price: [...PRICE], inStock: false, sort: 'popular', page: 1 };

const money = (n: number) => formatCurrency(n, 'USD', 'en-US', { maximumFractionDigits: 0 });

const toneOf = (stock: number): 'danger' | 'warning' | 'success' => (stock === 0 ? 'danger' : stock <= 5 ? 'warning' : 'success');

/** A product as a card shows it. */
export function card(item: Product) {
  const colour = colours.find((c) => c.value === item.colour);
  const type = types.find((t) => t.value === item.type);
  return {
    id: item.id, name: item.name, icon: item.icon, tone: colour?.tone ?? 'neutral', rating: item.rating,
    variant: [type?.label.replace(/s$/, ''), colour?.label].filter(Boolean).join(' · '),
    price: money(item.price),
    stock: item.stock === 0 ? 'Sold out' : item.stock <= 5 ? `Only ${item.stock} left` : 'In stock',
    stockTone: toneOf(item.stock),
  };
}

/** The products that match, sorted, and the page of them to show. */
export function query(list: Product[], q: Query) {
  const words = q.search.toLowerCase().split(/\s+/).filter(Boolean);
  const matches = list.filter((item) =>
    (!q.types.length || q.types.includes(item.type)) && (!q.colours.length || q.colours.includes(item.colour))
    && item.price >= q.price[0] && item.price <= q.price[1] && (!q.inStock || item.stock > 0)
    && words.every((w) => `${item.name} ${item.type} ${item.colour}`.toLowerCase().includes(w)));
  const by: Record<string, (a: Product, b: Product) => number> = {
    popular: (a, b) => a.rank - b.rank,
    new: (a, b) => b.added.localeCompare(a.added),
    'price-up': (a, b) => a.price - b.price || a.rank - b.rank,
    'price-down': (a, b) => b.price - a.price || a.rank - b.rank,
    rating: (a, b) => b.rating - a.rating || a.rank - b.rank,
  };
  const sorted = [...matches].sort(by[q.sort] ?? by['popular']);
  const pages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const page = Math.min(Math.max(1, q.page), pages);
  return { total: sorted.length, pages, page, items: sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE).map(card) };
}

const first = query(products, START);

export const data = {
  products,
  types,
  colours,
  sorts,
  priceMin: PRICE[0],
  priceMax: PRICE[1],
  priceValue: `${PRICE[0]},${PRICE[1]}`,
  pageSize: PAGE_SIZE,
  total: first.total,
  countText: `${first.total} bags`,
  items: first.items,
  cart: 4,
};
export type CatalogueData = typeof data;
