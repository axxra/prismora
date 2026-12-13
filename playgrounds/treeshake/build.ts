/**
 * Builds each entry on its own with Vite (production, Rollup tree-shaking) and prints JSON:
 * { [entry]: { code: string (all output JS concatenated), bytes, gzip (all but the lazy part of transitions), lazy
 * (gzip of that part, src/transition-run.ts) } }.
 */
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';

const dir = import.meta.dirname;
const only = process.argv[2];
const result: Record<string, { code: string; bytes: number; gzip: number; lazy: number }> = {};
for (const file of readdirSync(join(dir, 'entries'))) {
  const name = file.replace(/\.ts$/, '');
  if (only && name !== only) continue;
  const outDir = join(dir, 'dist', name);
  rmSync(outDir, { recursive: true, force: true });
  await build({
    configFile: false,
    logLevel: 'silent',
    root: dir,
    plugins: name.startsWith('svelte') ? [svelte()] : [],
    build: {
      outDir,
      emptyOutDir: true,
      minify: true,
      target: 'esnext',
      lib: { entry: join(dir, 'entries', file), formats: ['es'], fileName: 'index' },
      rollupOptions: { external: [/^react($|\/)/, /^vue$/, /^svelte($|\/)/] },
    },
  });
  const read = (f: string) => readFileSync(join(outDir, f), 'utf8');
  const files = readdirSync(outDir).filter((f) => f.endsWith('.js'));
  // The part of transitions that moves things (src/transition-run.ts) is loaded by import() the first time an element
  // opens or closes: counted apart, as `lazy`. Everything else counts as before (a wrapper's own lazy element too).
  const isLazy = (f: string) => f.startsWith('transition-run');
  const gz = (code: string) => Bun.gzipSync(new TextEncoder().encode(code)).length;
  const code = files.map(read).join('\n');
  const lazy = files.filter(isLazy).map(read).join('\n');
  result[name] = { code, bytes: code.length, gzip: gz(files.filter((f) => !isLazy(f)).map(read).join('\n')), lazy: lazy ? gz(lazy) : 0 };
}
await Bun.write(join(dir, "dist", "result.json"), JSON.stringify(result));
