import { constants, copyFileSync, linkSync, lstatSync, mkdirSync, readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { writeGuides } from './guides';

// An uploader may package only build/ without following a link outside it. Hard links keep both
// trees usable on their own while sharing file data with the static preview.
function stageDirectory(source: string, target: string) {
  mkdirSync(target);
  for (const entry of readdirSync(source, { withFileTypes: true })) {
    const from = join(source, entry.name);
    const to = join(target, entry.name);
    if (entry.isDirectory()) stageDirectory(from, to);
    else if (entry.isFile()) {
      try { linkSync(from, to); }
      catch {
        // The source may be on another volume or a filesystem without hard links.
        copyFileSync(from, to, constants.COPYFILE_EXCL);
      }
    } else throw new Error(`Unexpected file in the static site: ${from}`);
  }
}

/** Stage only the static adapter's public files, including headers and nested pages. */
export function stageSite(site: string) {
  const output = join(site, 'dist/static');
  const published = join(site, 'build');
  if (!lstatSync(output).isDirectory()) throw new Error(`Expected the static site in ${output}`);
  rmSync(published, { recursive: true, force: true });
  stageDirectory(output, published);
}

if (import.meta.main) {
  const site = join(import.meta.dir, '..');
  console.log(`site: ${writeGuides(join(site, 'dist/static'))} guides as Markdown`);
  stageSite(site);
  console.log('site: apps/site/build');
}
