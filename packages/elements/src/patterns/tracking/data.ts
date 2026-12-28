/**
 * Sample shipment of the order tracking page. Replace `order`, `steps`, `events` and `items` with what your store
 * and carrier return, and `loadScans` with a request to the carrier. The page and `behavior.ts` read nothing else.
 */

export interface ScanEvent {
  heading: string;
  /** Where the parcel was. */
  place: string;
  time: string;
  datetime: string;
  icon: string;
  /** The step this scan belongs to (an index of `steps`). */
  step: number;
  /** The map's description after this scan. */
  map: string;
}

export const steps = [
  { label: 'Ordered', description: 'Mon 7 Dec' },
  { label: 'Packed', description: 'Mon 7 Dec' },
  { label: 'Shipped', description: 'Tue 8 Dec' },
  { label: 'Out for delivery', description: 'Expected Thu 10 Dec' },
  { label: 'Delivered', description: 'Expected Thu 10 Dec' },
];

const last: ScanEvent = { heading: 'Arrived at the local depot', place: 'Leeds depot', time: 'Wed 9 Dec, 21:40', datetime: '2026-12-09T21:40', icon: 'warehouse', step: 2, map: 'Map: the parcel is at the Leeds depot, 6 km from your address.' };
/** Scans so far, newest first. */
export const events: ScanEvent[] = [
  last,
  { heading: 'In transit', place: 'Birmingham hub', time: 'Wed 9 Dec, 06:15', datetime: '2026-12-09T06:15', icon: 'truck', step: 2, map: 'Map: the parcel is at the Birmingham hub, 190 km from your address.' },
  { heading: 'Handed to the carrier', place: 'Fieldnote warehouse, Bristol', time: 'Tue 8 Dec, 16:02', datetime: '2026-12-08T16:02', icon: 'package-check', step: 2, map: 'Map: the parcel is in Bristol.' },
  { heading: 'Packed and labelled', place: 'Fieldnote warehouse, Bristol', time: 'Mon 7 Dec, 15:30', datetime: '2026-12-07T15:30', icon: 'package', step: 1, map: 'Map: the parcel is in Bristol.' },
  { heading: 'Order placed', place: 'fieldnote.example', time: 'Mon 7 Dec, 09:12', datetime: '2026-12-07T09:12', icon: 'shopping-cart', step: 0, map: 'Map: the parcel is in Bristol.' },
];

/** The sample's scans still to come, in order: "Refresh" brings one at a time. */
const upcoming: ScanEvent[] = [
  { heading: 'Out for delivery', place: 'Leeds, van 14', time: 'Thu 10 Dec, 07:05', datetime: '2026-12-10T07:05', icon: 'truck', step: 3, map: 'Map: the van is 2 km from your address, about 4 stops away.' },
  { heading: 'Delivered', place: 'Front door, signed by A. Lovelace', time: 'Thu 10 Dec, 11:48', datetime: '2026-12-10T11:48', icon: 'check-circle', step: 4, map: 'Map: the parcel was delivered to your address.' },
];

/** The scans after the last one on the page (its `datetime`), oldest first. In your app ask the carrier, and throw when no answer comes: the page says so and offers another try. */
export function loadScans(after: string): Promise<ScanEvent[]> {
  return new Promise((resolve) => setTimeout(() => resolve(upcoming.filter((scan) => scan.datetime > after).slice(0, 1)), 600));
}

export const deliveries = [
  { value: 'home', label: 'To my door', description: 'Someone signs for it' },
  { value: 'neighbour', label: 'With a neighbour', description: 'Tell us which one' },
  { value: 'safe', label: 'In a safe place', description: 'No signature; the driver takes a photo' },
  { value: 'locker', label: 'At a parcel locker', description: 'Calder Street locker, open all day' },
];

export const items = [
  { name: 'Field backpack', variant: 'Violet, 24 L', price: '$129.00', icon: 'backpack', tone: 'accent' },
  { name: 'Travel pouch set', variant: 'Sand · 2 sets', price: '$78.00', icon: 'package', tone: 'warning' },
  { name: 'Leather luggage tag', variant: 'Teal', price: '$14.00', icon: 'tag', tone: 'info' },
];

export const data = {
  order: 'FN-4821',
  tracking: 'FN4821GB0071936',
  carrier: 'Northline Parcels',
  window: 'Thursday 10 December, 10:00 to 13:00',
  address: '12 Calder Street, Leeds LS1 4AB',
  headline: 'Arriving Thursday',
  status: 'In transit',
  steps,
  current: last.step,
  events,
  map: last.map,
  place: last.place,
  deliveries,
  delivery: 'home',
  items,
  shipping: '$6.00',
  total: '$227.00',
  cart: 0,
};
export type TrackingData = typeof data;
