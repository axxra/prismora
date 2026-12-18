/** Keep the Pages publish path and the adapter's preview path on one copy of the build. */
import { lstatSync, readlinkSync, rmSync, symlinkSync } from 'node:fs';
import { join, resolve } from 'node:path';

const site = join(import.meta.dir, '..');
const output = join(site, 'dist/static');
const published = join(site, 'build');
const current = lstatSync(published, { throwIfNoEntry: false });
if (!current?.isSymbolicLink() || resolve(site, readlinkSync(published)) !== output) {
  // Older builds moved the adapter folder here, leaving preview without its static files.
  rmSync(published, { recursive: true, force: true });
  if (process.platform === 'win32') symlinkSync(output, published, 'junction');
  else symlinkSync('dist/static', published, 'dir');
}
console.log('site: apps/site/build');
