import type { IconData } from '@prismora/icons';
import * as BRANDS from '@prismora/icons/brands';
import { BRAND_ICONS } from '@prismora/icons/meta';
import { error } from '@sveltejs/kit';
import type { EntryGenerator } from './$types';

export const prerender = true;

const BY_NAME = new Map(Object.values(BRANDS as unknown as Record<string, IconData>).map((d) => [d.name, d]));

export const entries: EntryGenerator = () => BRAND_ICONS.map((b) => ({ name: b.name }));

/** One brand mark as a standalone SVG: the icons page draws it as a CSS mask, so it takes the text colour. */
export const GET = ({ params }) => {
  const d = BY_NAME.get(params.name);
  if (!d) error(404, 'No such brand mark');
  return new Response(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24">${d.body}</svg>`, {
    headers: { 'content-type': 'image/svg+xml' },
  });
};
