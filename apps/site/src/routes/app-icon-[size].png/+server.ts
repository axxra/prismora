import { error } from '@sveltejs/kit';
import { renderIcon } from '#lib/server/og.ts';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

/** PNG icons for the web app manifest and structured data (some platforms ignore SVG icons). */
const SIZES = ['192', '512'];
export const entries: EntryGenerator = () => SIZES.map((size) => ({ size }));

export const GET: RequestHandler = ({ params }) => {
  if (!SIZES.includes(params.size)) error(404, 'Unknown icon size');
  return new Response(renderIcon('@prismora/brand/app-icon.svg', Number(params.size)) as BodyInit, { headers: { 'content-type': 'image/png' } });
};
