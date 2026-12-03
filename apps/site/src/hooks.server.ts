import { noFlashScript } from '@prismora/theme';
import type { Handle } from '@sveltejs/kit';

/** Inline the no-flash theme script so the saved mode/theme applies before first paint. */
export const handle: Handle = ({ event, resolve }) =>
  resolve(event, { transformPageChunk: ({ html }) => html.replace('%pm.noflash%', noFlashScript) });
