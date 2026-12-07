/**
 * Builds the npm tarballs. In this repo every package exports its TypeScript sources (fast dev, no watch builds);
 * published packages must ship JavaScript and type declarations instead. This script stages each public package
 * in .publish/<dir>/ with compiled output and a rewritten package.json, then packs it into .publish/tarballs/.
 * The packages in the repo are not changed.
 *
 *   bun run build && bun run pack        stage and pack every public package
 *   bun run pack --no-pack               stage only (to inspect .publish/<dir>/)
 *   bun run pack --no-check              skip the import and type checks of the staged packages (tools/check-packed.ts)
 *
 * Per package:
 * - TypeScript: compiled 1:1 by tsc (keeps one module per element for tree-shaking), declarations included.
 *   Relative imports get explicit `.js` / `/index.js` so the output also loads in Node without a bundler.
 * - @prismora/angular: Angular's compiler in partial mode (the format Angular libraries publish).
 * - @prismora/svelte: svelte-package (.svelte files with their types).
 * - @prismora/cli: the self-contained dist/prismora.js from `bun run build:cli`.
 * - package.json: `./src/x.ts` exports become `{ types: ./dist/x.d.ts, default: ./dist/x.js }`, `workspace:*` becomes
 *   `^<version>`, dev-only fields are dropped, and repository / publishConfig are added.
 *
 * Release steps: docs/RELEASING.md.
 */
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';

const ROOT = join(import.meta.dir, '..');
const OUT = join(ROOT, '.publish');
const TARBALLS = join(OUT, 'tarballs');
const REPO = 'https://github.com/axxra/prismora';

type Json = Record<string, unknown>;
type Exports = string | { [k: string]: Exports };
export interface Pkg { dir: string; name: string; version: string; json: Json }

const readJson = (p: string) => JSON.parse(readFileSync(p, 'utf8')) as Json;

/** Public packages in dependency order (a package comes after everything it depends on). */
export function publicPackages(): Pkg[] {
  const all = readdirSync(join(ROOT, 'packages'))
    .filter((d) => existsSync(join(ROOT, 'packages', d, 'package.json')))
    .map((dir) => { const json = readJson(join(ROOT, 'packages', dir, 'package.json')); return { dir, name: json.name as string, version: json.version as string, json }; })
    .filter((p) => !p.json.private);
  const names = new Set(all.map((p) => p.name));
  const deps = (p: Pkg) => Object.keys({ ...(p.json.dependencies as Json), ...(p.json.peerDependencies as Json) }).filter((n) => names.has(n));
  const done: Pkg[] = [];
  while (done.length < all.length) {
    const next = all.find((p) => !done.includes(p) && deps(p).every((d) => done.some((q) => q.name === d)));
    if (!next) throw new Error('Dependency cycle between packages');
    done.push(next);
  }
  return done;
}

function run(cmd: string[], cwd = ROOT) {
  const r = Bun.spawnSync(cmd, { cwd, stdout: 'pipe', stderr: 'pipe' });
  if (r.exitCode !== 0) throw new Error(`${cmd.join(' ')} failed:\n${r.stdout.toString()}${r.stderr.toString()}`);
}

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
  const p = join(dir, f);
  return statSync(p).isDirectory() ? walk(p) : [p];
});

/** `./x` → `./x.js` or `./x/index.js`, judged by what exists next to the compiled file. */
function fixSpecifiers(dist: string) {
  const re = /(\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)(['"])(\.{1,2}\/[^'"\n]*)\2/g;
  for (const file of walk(dist)) {
    if (!/\.(js|d\.ts)$/.test(file)) continue;
    // Template sources are text handed to apps: the import lines inside those strings are not this file's imports.
    if (/[\\/]patterns[\\/]sources\.(js|d\.ts)$/.test(file)) continue;
    const src = readFileSync(file, 'utf8');
    const out = src.replace(re, (m, pre: string, q: string, spec: string) => {
      if (/\.(js|mjs|css|svelte|json)$/.test(spec)) return m;
      const target = join(dirname(file), spec);
      if (existsSync(`${target}.js`) || existsSync(`${target}.d.ts`)) return `${pre}${q}${spec}.js${q}`;
      if (existsSync(join(target, 'index.js')) || existsSync(join(target, 'index.d.ts'))) return `${pre}${q}${spec}/index.js${q}`;
      throw new Error(`${relative(ROOT, file)}: cannot resolve ${spec}`);
    });
    if (out !== src) writeFileSync(file, out);
  }
}

/** tsc for one package. rootDir is packages/ so imports of sibling packages compile without errors; only this
 * package's output is kept (siblings are dependencies, imported by name). */
function compileTs(p: Pkg, dist: string) {
  const own = join(ROOT, 'packages', p.dir, 'tsconfig.json');
  const tmp = join(OUT, '.tsc', p.dir);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const config = {
    extends: existsSync(own) ? own : join(ROOT, 'tsconfig.base.json'),
    compilerOptions: {
      noEmit: false, outDir: join(tmp, 'out'), rootDir: join(ROOT, 'packages'), declaration: true, sourceMap: false,
      declarationMap: false, noEmitOnError: true, types: ['bun'],
    },
    include: [join(ROOT, 'packages', p.dir, 'src')],
    exclude: ['**/*.test.ts', join(ROOT, 'packages', p.dir, 'src/standalone.ts')],
  };
  writeFileSync(join(tmp, 'tsconfig.json'), JSON.stringify(config, null, 2));
  run(['bun', '--bun', join(ROOT, 'node_modules/.bin/tsc'), '-p', join(tmp, 'tsconfig.json')]);
  cpSync(join(tmp, 'out', p.dir, 'src'), dist, { recursive: true });
}

function compileAngular(p: Pkg, dist: string) {
  // The package's own Angular (its lowest supported major), not the newer one the example app uses: an app's linker
  // rejects a library compiled with a newer Angular than its own.
  const ngc = join(ROOT, 'packages/angular/node_modules/.bin/ngc');
  if (!existsSync(ngc)) throw new Error('Angular compiler missing: run `bun install` (@angular/compiler-cli is a devDependency of packages/angular)');
  const tmp = join(OUT, '.ngc');
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const ng = (m: string) => join(ROOT, 'packages/angular/node_modules/@angular', m);
  writeFileSync(join(tmp, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2022', module: 'ES2022', moduleResolution: 'bundler', declaration: true, outDir: join(tmp, 'out'),
      // rootDir is packages/, as in compileTs: the entry re-exports the elements' types, so their sources are in the
      // program. Only this package's output is kept.
      rootDir: join(ROOT, 'packages'), experimentalDecorators: true, strict: true, skipLibCheck: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'], types: [],
      paths: { '@angular/core': [ng('core')], '@angular/forms': [ng('forms')], '@prismora/elements': [join(ROOT, 'packages/elements/src/index.ts')] },
    },
    files: [join(ROOT, 'packages', p.dir, 'src/index.ts')],
    // Partial compilation: the published format, linked by the app's Angular version at build time.
    angularCompilerOptions: { compilationMode: 'partial' },
  }, null, 2));
  run(['bun', '--bun', ngc, '-p', join(tmp, 'tsconfig.json')]);
  cpSync(join(tmp, 'out', p.dir, 'src'), dist, { recursive: true });
}

function compileSvelte(p: Pkg, dist: string) {
  run(['bun', '--bun', join(ROOT, 'packages', p.dir, 'node_modules/.bin/svelte-package'), '-i', 'src', '-o', dist], join(ROOT, 'packages', p.dir));
}

/** `./src/a/b.ts` → `./dist/a/b.js` (or `.d.ts`). */
const toDist = (v: string, ext: '.js' | '.d.ts') => v.replace(/^\.\/src\//, './dist/').replace(/\.ts$/, ext);

/**
 * Declarations for a stylesheet export. TypeScript 6 checks side-effect imports (`import '@prismora/css/foundation.css'`),
 * and only some frameworks declare `*.css` for the app (Next.js 15 does not): with this, the import resolves anywhere.
 */
const STYLESHEET_TYPES = './dist/stylesheet.d.ts';

function mapExports(e: Exports): Exports {
  if (typeof e === 'string' && e.endsWith('.css')) return { types: STYLESHEET_TYPES, default: e };
  if (typeof e === 'string') return e.startsWith('./src/') && e.endsWith('.ts') ? { types: toDist(e, '.d.ts'), default: toDist(e, '.js') } : e;
  const out: { [k: string]: Exports } = {};
  for (const [k, v] of Object.entries(e)) {
    if (typeof v === 'string' && k === 'types') out[k] = toDist(v, '.d.ts');
    else if (typeof v === 'string' && v.startsWith('./src/') && v.endsWith('.ts') && k !== '.' && !k.startsWith('./')) out[k] = toDist(v, '.js');
    else out[k] = mapExports(v);
  }
  return out;
}

function manifest(p: Pkg, version: string, names: Set<string>): Json {
  const j = structuredClone(p.json);
  for (const f of ['license', 'description'] as const) if (!j[f]) throw new Error(`${p.name}: package.json has no "${f}"`);
  j.version = version;
  for (const field of ['dependencies', 'peerDependencies'] as const) {
    const deps = j[field] as Record<string, string> | undefined;
    if (!deps) continue;
    for (const [n, v] of Object.entries(deps)) if (v.startsWith('workspace:')) {
      if (!names.has(n)) throw new Error(`${p.name} depends on private ${n}`);
      deps[n] = `^${version}`;
    }
  }
  delete j.devDependencies;
  delete j.scripts;
  if (j.exports && p.dir !== 'cli') j.exports = mapExports(j.exports as Exports);
  if (p.dir === 'cli') delete j.exports; // command-line tool only; nothing to import
  if (p.dir === 'mcp') j.bin = { 'prismora-mcp': './dist/bin.js' };
  if (p.dir === 'svelte') { j.svelte = './dist/index.js'; }
  // npm stores bin paths without a leading ./ (and warns when publishing otherwise).
  if (j.bin && typeof j.bin === 'object') j.bin = Object.fromEntries(Object.entries(j.bin as Record<string, string>).map(([k, v]) => [k, v.replace(/^\.\//, '')]));
  // Old resolvers (and the npm site) look at main/types.
  const dot = (j.exports as Json | undefined)?.['.'];
  if (dot && typeof dot === 'object') {
    const d = dot as Json;
    j.types = d.types; j.main = d.default ?? d.svelte;
  }
  if (Array.isArray(j.sideEffects)) j.sideEffects = [...new Set((j.sideEffects as string[]).map((s) => s.startsWith('./src/') ? toDist(s, '.js') : s))];
  const keep = (j.files as string[] | undefined)?.filter((f) => f !== 'src' && f !== 'dist') ?? [];
  if (p.dir === 'css') keep.push('src');
  j.files = [...new Set(['dist', ...keep])];
  j.author = 'Aravind Kumar';
  j.homepage = 'https://www.prismora.design';
  j.repository = { type: 'git', url: `git+${REPO}.git`, directory: `packages/${p.dir}` };
  j.bugs = { url: `${REPO}/issues` };
  j.keywords = [...new Set(['prismora', 'design-system', ...((j.keywords as string[]) ?? []), ...KEYWORDS[p.dir] ?? []])];
  j.publishConfig = { access: 'public' };
  // Stable key order for a readable package.json on npm.
  const order = ['name', 'version', 'description', 'keywords', 'homepage', 'bugs', 'repository', 'license', 'author', 'type', 'main', 'types', 'svelte', 'bin', 'exports', 'files', 'sideEffects', 'engines', 'dependencies', 'peerDependencies', 'peerDependenciesMeta', 'publishConfig'];
  return Object.fromEntries([...order.filter((k) => k in j).map((k) => [k, j[k]]), ...Object.entries(j).filter(([k]) => !order.includes(k))]);
}

const KEYWORDS: Record<string, string[]> = {
  css: ['css', 'design-tokens', 'oklch', 'cascade-layers'], elements: ['web-components', 'custom-elements', 'lit', 'ui', 'components'],
  react: ['react', 'components'], vue: ['vue', 'components'], svelte: ['svelte', 'components'], solid: ['solid-js', 'components'],
  angular: ['angular', 'forms'], theme: ['theme', 'dark-mode', 'oklch'], tokens: ['design-tokens'], color: ['color', 'oklch', 'contrast', 'apca'],
  motion: ['animation', 'easing'], icons: ['icons', 'svg'], fonts: ['fonts', 'typography'], mcp: ['mcp', 'model-context-protocol', 'ai'], cli: ['cli'],
};

export function stage(p: Pkg, version: string, names: Set<string>): string {
  const src = join(ROOT, 'packages', p.dir);
  const dest = join(OUT, p.dir);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });
  const dist = join(dest, 'dist');
  if (p.dir === 'cli') {
    if (!existsSync(join(src, 'dist/prismora.js'))) throw new Error('Run `bun run build` first (CLI bundle missing)');
    cpSync(join(src, 'bin'), join(dest, 'bin'), { recursive: true });
    cpSync(join(src, 'dist/prismora.js'), join(dist, 'prismora.js'));
  } else if (p.dir === 'css') {
    if (!existsSync(join(src, 'dist/prismora.css'))) throw new Error('Run `bun run build` first (CSS missing)');
    cpSync(join(src, 'dist'), dist, { recursive: true });
    cpSync(join(src, 'src'), join(dest, 'src'), { recursive: true });
  } else if (p.dir === 'angular') compileAngular(p, dist);
  else if (p.dir === 'svelte') compileSvelte(p, dist);
  else compileTs(p, dist);
  if (existsSync(dist) && p.dir !== 'css' && p.dir !== 'cli') fixSpecifiers(dist);
  // Extra files the package lists besides src/dist (fonts/css, elements' manifests, theme's browser bundle).
  for (const f of (p.json.files as string[] | undefined) ?? []) {
    if (['src', 'dist', 'bin'].includes(f) || f.includes('*')) continue;
    if (existsSync(join(src, f))) cpSync(join(src, f), join(dest, f), { recursive: true });
  }
  if (p.dir === 'elements') {
    if (!existsSync(join(src, 'dist/prismora.standalone.js'))) throw new Error('Run `bun run build` first (standalone bundle missing)');
    for (const f of ['prismora.standalone.js', 'prismora.standalone.js.map']) cpSync(join(src, 'dist', f), join(dist, f));
  }
  if (p.dir === 'theme') cpSync(join(src, 'dist/browser.js'), join(dist, 'browser.js')); // prebuilt no-flash bundle
  if (p.dir === 'mcp') {
    const bin = join(dist, 'bin.js');
    writeFileSync(bin, `#!/usr/bin/env node\n${readFileSync(bin, 'utf8').replace(/^#!.*\n/, '')}`);
  }
  for (const f of ['README.md', 'LICENSE']) {
    const from = existsSync(join(src, f)) ? join(src, f) : join(ROOT, f);
    cpSync(from, join(dest, f));
  }
  const json = manifest(p, version, names);
  if (JSON.stringify(json.exports ?? {}).includes(STYLESHEET_TYPES)) {
    mkdirSync(join(dest, 'dist'), { recursive: true });
    writeFileSync(join(dest, STYLESHEET_TYPES), '// A stylesheet: importing it adds its CSS to the page and exports nothing.\nexport {};\n');
  }
  writeFileSync(join(dest, 'package.json'), `${JSON.stringify(json, null, 2)}\n`);
  return dest;
}

if (import.meta.main) {
  const pkgs = publicPackages();
  const versions = new Set(pkgs.map((p) => p.version));
  if (versions.size !== 1) throw new Error(`Packages have different versions (${[...versions].join(', ')}): run bun tools/version.ts <version>`);
  const version = [...versions][0]!;
  const names = new Set(pkgs.map((p) => p.name));
  rmSync(OUT, { recursive: true, force: true });
  mkdirSync(TARBALLS, { recursive: true });
  for (const p of pkgs) {
    const dest = stage(p, version, names);
    if (!process.argv.includes('--no-pack')) run(['bun', 'pm', 'pack', '--destination', TARBALLS, '--quiet'], dest);
    console.log(`${p.name}@${version}`);
  }
  rmSync(join(OUT, '.tsc'), { recursive: true, force: true });
  rmSync(join(OUT, '.ngc'), { recursive: true, force: true });
  writeFileSync(join(OUT, 'order.json'), JSON.stringify(pkgs.map((p) => ({ name: p.name, dir: p.dir })), null, 2));
  console.log(`staged ${pkgs.length} packages in .publish/, tarballs in .publish/tarballs/`);
  // What a consumer does first: import every entry in Node (server rendering) and type-check with skipLibCheck off.
  if (!process.argv.includes('--no-check')) {
    const { checkPacked } = await import('./check-packed');
    await checkPacked(pkgs);
  }
}
