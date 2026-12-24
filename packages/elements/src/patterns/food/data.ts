/**
 * Sample menu of the food order screen. Replace `restaurant`, `sections` and `fees` with what your ordering API
 * returns: the cart, the totals and the delivery time are worked out from them by `totals`, and the page and
 * `behavior.ts` read nothing else. Replace the `.pm-art` placeholders with photos of the dishes.
 */
import { formatCurrency } from '../../utils/format';

export interface Dish {
  id: string;
  name: string;
  description: string;
  price: number;
  /** Shown after the description: "Vegetarian", "Spicy". */
  note: string;
  icon: string;
  tone: 'accent' | 'secondary' | 'success' | 'warning' | 'danger' | 'info';
}
export interface Section { id: string; title: string; dishes: Dish[] }

export const sections: Section[] = [
  { id: 'popular', title: 'Popular', dishes: [
    { id: 'margherita', name: 'Margherita', description: 'Tomato, fior di latte, basil', price: 11.5, note: 'Vegetarian', icon: 'pizza', tone: 'danger' },
    { id: 'carbonara', name: 'Carbonara', description: 'Rigatoni, guanciale, egg yolk, pecorino', price: 14, note: 'Most ordered', icon: 'soup', tone: 'warning' },
  ] },
  { id: 'pizza', title: 'Pizza', dishes: [
    { id: 'diavola', name: 'Diavola', description: 'Tomato, mozzarella, spicy salami, chilli honey', price: 13.5, note: 'Spicy', icon: 'pizza', tone: 'danger' },
    { id: 'funghi', name: 'Funghi', description: 'Mushrooms, thyme, taleggio, no tomato', price: 13, note: 'Vegetarian', icon: 'pizza', tone: 'warning' },
  ] },
  { id: 'salads', title: 'Salads', dishes: [
    { id: 'panzanella', name: 'Panzanella', description: 'Bread, tomato, cucumber, red onion', price: 9, note: 'Vegan', icon: 'salad', tone: 'success' },
    { id: 'caesar', name: 'Caesar', description: 'Romaine, anchovy, parmesan, croutons', price: 10.5, note: '', icon: 'salad', tone: 'success' },
  ] },
  { id: 'drinks', title: 'Drinks', dishes: [
    { id: 'lemonade', name: 'Lemonade', description: 'Pressed lemons, a little mint', price: 4, note: 'Vegan', icon: 'coffee', tone: 'info' },
    { id: 'espresso', name: 'Espresso', description: 'Double shot', price: 3, note: '', icon: 'coffee', tone: 'secondary' },
  ] },
];

/** Delivery fee, service fee, smallest order and the time each way of getting the food takes. */
export const fees = { delivery: 2.99, service: 1.5, minimum: 12, deliveryTime: '25–35 min', pickupTime: '15 min' };

export const money = (n: number) => formatCurrency(n, 'USD', 'en-US');
export const dishById = (id: string) => sections.flatMap((s) => s.dishes).find((d) => d.id === id);

/** Everything the cart sheet and the cart button show, from the quantities and the way of getting the food. */
export function totals(cart: Map<string, number>, mode: string) {
  let subtotal = 0;
  let items = 0;
  for (const [id, quantity] of cart) {
    subtotal += (dishById(id)?.price ?? 0) * quantity;
    items += quantity;
  }
  const delivery = mode === 'delivery' && items ? fees.delivery : 0;
  const service = items ? fees.service : 0;
  return {
    items,
    itemsText: `${items} ${items === 1 ? 'item' : 'items'}`,
    subtotal: money(subtotal),
    delivery: delivery ? money(delivery) : 'Free',
    service: money(service),
    total: money(subtotal + delivery + service),
    /** What is missing to the smallest order, or '' once it is reached. */
    short: subtotal && subtotal < fees.minimum ? money(fees.minimum - subtotal) : '',
  };
}

/**
 * What "Try again" waits for, after a moment. In your app load the data of this page again (your framework has a way),
 * and throw when no answer comes: the page says so and offers another try.
 */
export function reload(): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, 600));
}

export const data = {
  restaurant: { name: 'Trattoria Luca', kind: 'Italian', rating: 4.7, ratingText: '4.7 (1,240)', distance: '1.2 km' },
  /** The menu as the page shows it: the price as text, and the note after the description. */
  menu: sections.map((s) => ({ ...s, dishes: s.dishes.map((d) => ({ ...d, priceText: money(d.price), detail: d.note ? `${d.description} · ${d.note}` : d.description })) })),
  mode: 'delivery',
  eta: fees.deliveryTime,
  deliveryFee: money(fees.delivery),
  minimum: money(fees.minimum),
};
export type FoodData = typeof data;
