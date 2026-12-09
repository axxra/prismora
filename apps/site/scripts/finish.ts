/** The static site where the repository's tests and Cloudflare Pages read it: apps/site/build. */
import { renameSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const site = join(import.meta.dir, '..');
rmSync(join(site, 'build'), { recursive: true, force: true });
renameSync(join(site, 'dist/static'), join(site, 'build'));
console.log('site: apps/site/build');
