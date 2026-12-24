/**
 * Sample shop of the store home. Replace `departments`, `products`, `arrivals` and `perks` with what your store
 * returns, `cart` with the number of items in the visitor's cart, and `subscribe` with a request to your server. The
 * page and `behavior.ts` read nothing else.
 * Replace the `.pm-art` placeholders in the page with your photos.
 */
import { formatCurrency } from '../../utils/format';

export type Department = 'bags' | 'travel' | 'accessories';
/** Colour roles a badge can take. */
export type Tone = 'accent' | 'secondary' | 'neutral' | 'success' | 'warning' | 'danger' | 'info';

export interface Product {
  id: string;
  name: string;
  department: Department;
  variant: string;
  price: number;
  priceText: string;
  rating: number;
  icon: string;
  tone: string;
  /** A short label on the card ("New", "−20%"), or empty. */
  badge: string;
  badgeTone: Tone;
}

const money = (n: number) => formatCurrency(n, 'USD', 'en-US', { maximumFractionDigits: 0 });
const product = (p: Omit<Product, 'priceText'>): Product => ({ ...p, priceText: money(p.price) });

export const products: Product[] = [
  product({ id: 'field-backpack', name: 'Field backpack', department: 'bags', variant: 'Violet · 24 L', price: 129, rating: 4, icon: 'backpack', tone: 'accent', badge: 'Best seller', badgeTone: 'accent' }),
  product({ id: 'weekender', name: 'Weekender duffel', department: 'travel', variant: 'Sand · 40 L', price: 179, rating: 4.8, icon: 'luggage', tone: 'warning', badge: 'New', badgeTone: 'success' }),
  product({ id: 'commuter', name: 'Commuter brief', department: 'bags', variant: 'Teal · 14 L', price: 149, rating: 4.4, icon: 'briefcase', tone: 'info', badge: '', badgeTone: 'neutral' }),
  product({ id: 'market-tote', name: 'Market tote', department: 'bags', variant: 'Sand · 18 L', price: 59, rating: 4.7, icon: 'shopping-bag', tone: 'warning', badge: '', badgeTone: 'neutral' }),
  product({ id: 'card-wallet', name: 'Card wallet', department: 'accessories', variant: 'Violet leather', price: 35, rating: 4.5, icon: 'wallet', tone: 'accent', badge: '−20%', badgeTone: 'danger' }),
  product({ id: 'cabin-roller', name: 'Cabin roller', department: 'travel', variant: 'Teal · 36 L', price: 249, rating: 4.3, icon: 'luggage', tone: 'info', badge: '', badgeTone: 'neutral' }),
];

export const departments = [
  { id: 'bags', title: 'Bags', text: 'Backpacks, totes and briefs for every day.', count: '18 styles', href: '/bags', icon: 'backpack', tone: 'accent' },
  { id: 'travel', title: 'Travel', text: 'Duffels and cabin cases that fit the overhead bin.', count: '11 styles', href: '/travel', icon: 'plane', tone: 'info' },
  { id: 'accessories', title: 'Accessories', text: 'Wallets, pouches and tags in the same canvas.', count: '18 styles', href: '/accessories', icon: 'tag', tone: 'warning' },
  { id: 'sale', title: 'Sale', text: 'Last colours of the season, up to 30% off.', count: '9 styles', href: '/sale', icon: 'percent', tone: 'danger' },
];

export const arrivals = [
  { id: 'sling', name: 'Day sling', priceText: '$69', icon: 'shopping-bag', tone: 'info' },
  { id: 'wash-bag', name: 'Wash bag', priceText: '$29', icon: 'package', tone: 'warning' },
  { id: 'laptop-sleeve', name: 'Laptop sleeve', priceText: '$45', icon: 'laptop', tone: 'accent' },
  { id: 'rain-cover', name: 'Rain cover', priceText: '$19', icon: 'umbrella', tone: 'info' },
  { id: 'bike-pannier', name: 'Bike pannier', priceText: '$99', icon: 'bike', tone: 'success' },
  { id: 'trail-pack', name: 'Trail pack', priceText: '$139', icon: 'mountain', tone: 'accent' },
];

export const perks = [
  { icon: 'truck', title: 'Free delivery from $250', text: 'Order before 3 pm and it leaves today.' },
  { icon: 'rotate-ccw', title: 'Free returns for 30 days', text: 'Hand it in at any post office.' },
  { icon: 'shield-check', title: 'Repairs for life', text: 'Send it back and we mend it, at no cost.' },
  { icon: 'recycle', title: 'Recycled canvas', text: 'Made from 60 plastic bottles a bag.' },
];

/** Adds the address to your list, after a moment. In your app ask your server, and throw when it did not work: the page says so and lets the person try again. */
export function subscribe(_email: string): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 700));
}

export const data = {
  cart: 4,
  promoCode: 'WINTER20',
  departments,
  products,
  arrivals,
  perks,
  filters: [
    { value: 'all', label: 'All' },
    { value: 'bags', label: 'Bags' },
    { value: 'travel', label: 'Travel' },
    { value: 'accessories', label: 'Accessories' },
  ],
};
export type StorefrontData = typeof data;
