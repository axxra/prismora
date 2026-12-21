import { existsSync, readFileSync, readdirSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

/** Keep imports readable during CSS generation, including while a dev server is watching the modules. */
export function writeCssOutput(files: ReadonlyMap<string, string>, generatedDirs: readonly string[]): void {
  for (const [file, content] of files) {
    if (existsSync(file) && readFileSync(file, 'utf8') === content) continue;
    const temp = `${file}.${process.pid}.tmp`;
    try {
      writeFileSync(temp, content, { flag: 'wx' });
      renameSync(temp, file);
    } finally {
      rmSync(temp, { force: true });
    }
  }
  // A failed build must leave every previous import in place. Only these two generated directories are pruned.
  for (const dir of generatedDirs) {
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isFile() && /\.(css|ts)$/.test(entry.name) && !files.has(file)) rmSync(file);
    }
  }
}
