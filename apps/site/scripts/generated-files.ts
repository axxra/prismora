import { lstatSync, mkdirSync, readFileSync, readdirSync, unlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

/** Track just this build's outputs. Unchanged assets must not wake a file watcher. */
export function generatedFiles() {
  const directories = new Set<string>();
  const files = new Set<string>();
  function prepare(dir: string) {
    if (directories.has(dir)) return;
    mkdirSync(dir, { recursive: true });
    if (!lstatSync(dir).isDirectory()) throw new Error(`Expected a generated directory: ${dir}`);
    directories.add(dir);
  }
  function write(file: string, data: string | Uint8Array) {
    prepare(dirname(file));
    files.add(file);
    const old = lstatSync(file, { throwIfNoEntry: false });
    if (old && !old.isFile()) throw new Error(`Expected a generated file: ${file}`);
    const bytes = Buffer.from(data);
    if (old?.size === bytes.length && bytes.equals(readFileSync(file))) return;
    writeFileSync(file, bytes);
  }
  function prune(dir: string, generated: RegExp) {
    prepare(dir);
    for (const entry of readdirSync(dir, { withFileTypes: true })) {
      const file = join(dir, entry.name);
      if (entry.isFile() && generated.test(entry.name) && !files.has(file)) unlinkSync(file);
    }
  }
  return { write, prune };
}
