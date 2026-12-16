/** Serves the built site (apps/site/build) as Cloudflare Pages does: `/x` is `x.html` or `x/index.html`. */
import { serve } from '../../../tools/browser.ts';
import { join } from 'node:path';

const port = Number(process.argv.find((a) => /^\d+$/.test(a)) ?? process.env.PORT ?? 4173);
const server = serve(join(import.meta.dir, '../build'), port);
console.log(`www.prismora.design preview: http://localhost:${server.port}/`);
