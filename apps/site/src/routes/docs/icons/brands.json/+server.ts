import { BRAND_ICONS } from '@prismora/icons/meta';

export const prerender = true;

/**
 * The brand index for the icons page: `[name, title]` pairs, sorted by title. Fetched when the page first needs a
 * brand (overview, the Brands category or a search), so the page itself carries no brand data. The drawings are
 * separate files, `/docs/icons/brand/<name>.svg`, loaded only for the tiles on screen.
 */
export const GET = () =>
  new Response(
    JSON.stringify(
      [...BRAND_ICONS].sort((a, b) => a.title.localeCompare(b.title, 'en')).map((b) => [b.name, b.title]),
    ),
    { headers: { 'content-type': 'application/json' } },
  );
