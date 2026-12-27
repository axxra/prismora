/**
 * Sample product of the product page. Replace `product`, `colours`, `sizes`, `stock` and `reviews` with what your
 * store returns: price, stock and the review summary are worked out from them, and the page and `behavior.ts`
 * read nothing else. Replace the `.pm-art` placeholders in the page with your photos.
 */

export const colours = [
  { value: 'violet', label: 'Violet', tone: 'accent' },
  { value: 'teal', label: 'Teal', tone: 'info' },
  { value: 'sand', label: 'Sand', tone: 'warning' },
];
const medium = { value: '24', label: '24 L', price: 129, fits: 'A 16-inch laptop and a weekend of things' };
export const sizes = [
  { value: '18', label: '18 L', price: 109, fits: 'A 13-inch laptop and a day of things' },
  medium,
  { value: '32', label: '32 L', price: 159, fits: 'A 16-inch laptop and four days of things' },
];
/** Pieces in stock for each colour and size. A combination that is not listed has plenty. */
export const stock: Record<string, number> = { 'sand-32': 0, 'teal-18': 2, 'violet-32': 4 };
export const inStock = (colour: string, size: string) => stock[`${colour}-${size}`] ?? 25;

export interface Review { name: string; rating: number; date: string; title: string; text: string }
export const reviews: Review[] = [
  { name: 'Grace H.', rating: 5, date: '28 November 2026', title: 'Three trips, no complaints', text: 'Survived a downpour in Lisbon with everything dry. The laptop sleeve is properly padded.' },
  { name: 'Alan T.', rating: 4, date: '21 November 2026', title: 'Great bag, stiff zips', text: 'Fits more than it looks. The zips needed a week to loosen up.' },
  { name: 'Katherine J.', rating: 5, date: '14 November 2026', title: 'Fits under the seat', text: 'The 24 L goes under every cabin seat I have tried. Comfortable when full.' },
  { name: 'Tim B.', rating: 3, date: '2 November 2026', title: 'Good, but the pocket is small', text: 'I wanted a bigger front pocket for cables. Otherwise well made.' },
  { name: 'Margaret H.', rating: 5, date: '25 October 2026', title: 'Bought a second one', text: 'One for me, one for my partner. The sand colour is lovely.' },
  { name: 'Linus T.', rating: 4, date: '12 October 2026', title: 'Solid', text: 'Straps are comfortable on a bike. Would like a chest strap.' },
  { name: 'Hedy L.', rating: 2, date: '30 September 2026', title: 'Colour was not as shown', text: 'The teal is greener than in the photos. Returned it without trouble.' },
];

/** Average and count, for the line under the title. */
export function summary(list: Review[]): { average: number; text: string } {
  const average = list.length ? list.reduce((sum, r) => sum + r.rating, 0) / list.length : 0;
  return { average: Math.round(average * 10) / 10, text: `${average.toFixed(1)} from ${list.length} ${list.length === 1 ? 'review' : 'reviews'}` };
}

const start = summary(reviews);

export const data = {
  name: 'Field backpack',
  blurb: 'Waterproof recycled canvas, a padded laptop sleeve and a lifetime warranty. Made to go under an aeroplane seat.',
  colours,
  sizes,
  colour: 'violet',
  size: medium.value,
  price: `$${medium.price}`,
  fits: medium.fits,
  views: [
    { label: 'Field backpack, front', icon: 'backpack' },
    { label: 'Field backpack, laptop sleeve', icon: 'laptop' },
    { label: 'Field backpack, as cabin luggage', icon: 'luggage' },
  ],
  specs: [
    { label: 'Material', value: 'Recycled canvas, waterproof coating' },
    { label: 'Weight', value: '0.9 kg (24 L)' },
    { label: 'Laptop sleeve', value: 'Padded, up to 16 inches' },
    { label: 'Pockets', value: 'Front, two side, one hidden at the back' },
    { label: 'Warranty', value: 'Lifetime repairs' },
    { label: 'Made in', value: 'Portugal' },
  ],
  reviews,
  average: start.average,
  reviewText: start.text,
  cart: 4,
};
export type ProductData = typeof data;
