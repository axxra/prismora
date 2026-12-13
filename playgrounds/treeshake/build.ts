/**
 * Builds each entry on its own with Vite (production, Rollup tree-shaking) and prints JSON:
 * { [entry]: { code: string (all output JS concatenated), bytes, gzip (all but the lazy part of transitions), lazy
 * (gzip of that part: src/transition-run.ts and the transition sheet) } }.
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
  // What transitions load by import() (src/transition-run.ts, the moving part, and the transition sheet, filled after
  // the first render: src/transition-sheet.ts) is counted apart, as `lazy`: the chunks only those imports reach.
  // Everything else counts as before (a wrapper's own lazy element too).
  const statics = (f: string) => [...read(f).matchAll(/(?:from|import)\s*["']\.\/([\w.-]+\.js)["']/g)].map((m) => m[1] ?? '');
  const dynamics = (f: string) => [...read(f).matchAll(/import\(\s*["']\.\/([\w.-]+\.js)["']\s*\)/g)].map((m) => m[1] ?? '');
  const eager = new Set<string>();
  const reach = (f: string) => {
    if (eager.has(f) || !files.includes(f)) return;
    eager.add(f);
    for (const g of statics(f)) reach(g);
    for (const g of dynamics(f)) if (!g.startsWith('transition')) reach(g);
  };
  reach('index.js');
  const isLazy = (f: string) => !eager.has(f);
  const gz = (code: string) => Bun.gzipSync(new TextEncoder().encode(code)).length;
  const code = files.map(read).join('\n');
  const lazy = files.filter(isLazy).map(read).join('\n');
  result[name] = { code, bytes: code.length, gzip: gz(files.filter((f) => !isLazy(f)).map(read).join('\n')), lazy: lazy ? gz(lazy) : 0 };
}
await Bun.write(join(dir, "dist", "result.json"), JSON.stringify(result));
