import { join } from 'node:path';
import { searchIndex } from '#lib/server/search-index.ts';

/** The index of ⌘K, fetched when the palette first opens. Prerendered: the pages are read from the site's folder, where builds run. */
export const GET = () => new Response(JSON.stringify(searchIndex(join(process.cwd(), 'src/routes'))), { headers: { 'content-type': 'application/json' } });
