/**
 * Builds each entry on its own with Vite (production, Rollup tree-shaking) and prints JSON:
 * { [entry]: { code: string (all output JS concatenated), bytes, gzip } }.
 */
import { readdirSync, readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { build } from 'vite';

const dir = import.meta.dirname;
const only = process.argv[2];
const result: Record<string, { code: string; bytes: number; gzip: number }> = {};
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
  const code = readdirSync(outDir).filter((f) => f.endsWith('.js')).map((f) => readFileSync(join(outDir, f), 'utf8')).join('\n');
  result[name] = { code, bytes: code.length, gzip: Bun.gzipSync(new TextEncoder().encode(code)).length };
}
await Bun.write(join(dir, "dist", "result.json"), JSON.stringify(result));
