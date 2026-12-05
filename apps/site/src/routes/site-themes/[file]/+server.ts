import { error } from '@sveltejs/kit';
import { SITE_THEMES_CSS, SITE_THEMES_FILE } from '#lib/server/site-themes.ts';
import type { EntryGenerator, RequestHandler } from './$types';

export const prerender = true;

export const entries: EntryGenerator = () => [{ file: SITE_THEMES_FILE }];

/** The showcase themes, linked from every page. The name changes with the content: static/_headers lets browsers keep it. */
export const GET: RequestHandler = ({ params }) => {
  if (params.file !== SITE_THEMES_FILE) error(404, 'Unknown stylesheet');
  return new Response(SITE_THEMES_CSS, { headers: { 'content-type': 'text/css; charset=utf-8' } });
};
