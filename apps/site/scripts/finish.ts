/** The static site where the repository's tests and Cloudflare Pages read it: apps/site/build. */
import { createHash } from 'node:crypto';
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const site = join(import.meta.dir, '..');
// Only the layout CSS emitted by Fyrqo in the home page head is shared by every route.
// Never authorize arbitrary styles from a demo, a code sample or a page body.
const output = join(site, 'dist/static');
const head = readFileSync(join(output, 'index.html'), 'utf8').split('</head>')[0] ?? '';
const sheets = [...head.matchAll(/<style>([\s\S]*?)<\/style>/g)];
const layout = sheets[0]?.[1];
if (sheets.length !== 1 || !layout?.includes('fyrqo-outlet{display:contents}')) {
  throw new Error('Review the inline layout CSS before updating the site CSP');
}
const hash = createHash('sha256').update(layout).digest('base64');
const headers = join(output, '_headers');
const policy = readFileSync(headers, 'utf8');
const self = "style-src 'self'";
if (!policy.includes(self + ';')) throw new Error('Missing stylesheet policy');
writeFileSync(headers, policy.replace(self + ';', self + " 'sha256-" + hash + "';"));

rmSync(join(site, 'build'), { recursive: true, force: true });
renameSync(output, join(site, 'build'));
console.log('site: apps/site/build');
