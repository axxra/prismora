// Bundles @prismora/elements for browsers (ESM). Lit is kept external for npm consumers
// and bundled into a standalone CDN-style build for plain HTML.
import { readdirSync, rmSync } from 'node:fs';
import { join } from 'node:path';

const root = join(import.meta.dir, '../packages/elements');
// Lit ships a development build (checks and a console warning) and a production one. The bundler takes the
// development one unless the process was started with NODE_ENV=production: `bun run build:elements` does that,
// and the check below fails the build when it was not.
// Chunk names carry a hash of their content: without this every build left its old chunks behind (117 MB after a week).
rmSync(join(root, 'dist'), { recursive: true, force: true });
const shared = { target: 'browser' as const, format: 'esm' as const, minify: true, sourcemap: 'linked' as const };

const npm = await Bun.build({
  ...shared,
  // One entry per component so `@prismora/elements/<name>` ships only that element.
  entrypoints: [
    join(root, 'src/index.ts'),
    join(root, 'src/define.ts'),
    join(root, 'src/toast.ts'),
    ...readdirSync(join(root, 'src/components')).map((f) => join(root, 'src/components', f)),
  ],
  outdir: join(root, 'dist'),
  external: ['lit', 'lit/*', '@lit/*', '@prismora/*'],
  splitting: true,
});
// In the all-elements bundle, put shadow CSS together so repeated declarations fall within
// a compressor's window. These modules have no side effects, and unused sheets are still shaken
// out. This order never changes the order in which each component adopts its sheets.
const browserEntry = join(root, 'src/standalone-entry.ts');
const sheets = readdirSync(join(root, 'src/styles')).filter((name) => name.endsWith('.ts')).sort();
const standalone = await Bun.build({
  ...shared,
  entrypoints: [browserEntry],
  files: { [browserEntry]: [...sheets.map((name) => `import './styles/${name}';`), "import './standalone';"].join('\n') },
  outdir: join(root, 'dist'),
  naming: 'prismora.standalone.js',
  banner: '/*! Bundled licenses in THIRD-PARTY-LICENSES */',
  // Every element is in this bundle already: the table that loads an AI answer's elements on demand would only
  // repeat them as lazy modules (about 4 KB gzip).
  plugins: [{ name: 'no-lazy-elements', setup(build) { build.onLoad({ filter: /[\\/]ai[\\/]load\.ts$/ }, () => ({ contents: 'export const need = () => {};', loader: 'ts' })); } }],
});
for (const r of [npm, standalone]) if (!r.success) { console.error(r.logs); process.exit(1); }
if ((await Bun.file(join(root, 'dist/prismora.standalone.js')).text()).includes('Lit is in dev mode')) throw new Error('prismora.standalone.js holds the development build of Lit: run this with NODE_ENV=production (bun run build:elements)');
const size = (await Bun.file(join(root, 'dist/prismora.standalone.js')).arrayBuffer()).byteLength;
const gz = Bun.gzipSync(new Uint8Array(await Bun.file(join(root, 'dist/prismora.standalone.js')).arrayBuffer())).length;
console.log(`elements: standalone ${(size / 1024).toFixed(1)} KB (${(gz / 1024).toFixed(1)} KB gzip)`);
