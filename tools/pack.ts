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
 * - @prismora/elements: its own sources with tsc, then each framework wrapper (src/<framework>/) on its own, into
 *   dist/<framework>/: react, vue and solid with tsc and their tsconfig.<framework>.json, angular with Angular's compiler
 *   in partial mode (the format Angular libraries publish), svelte with svelte-package (.svelte files with their types).
 *   The CSS (css/src, css/dist) and the theme's browser bundle (dist/theme/browser.js) are copied as built.
 * - @prismora/cli: the self-contained dist/prismora.js from `bun run build:cli`.
 * - package.json: `./src/x.ts` exports become `{ types: ./dist/x.d.ts, default: ./dist/x.js }` (`imports` follow them),
 *   `workspace:*` becomes `^<version>`, dev-only fields are dropped, and repository / publishConfig are added.
 *
 * Release steps: docs/RELEASING.md.
 */
import { isRecord } from '../packages/elements/src/utils/validate';
import { type Json, jsonOf, readJson, textEntries, textOf, textsOf } from './json';
import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join, relative } from 'node:path';
import { REPO_URL, SITE_URL } from '../packages/elements/src/version';

const ROOT = join(import.meta.dir, '..');
const OUT = join(ROOT, '.publish');
const TARBALLS = join(OUT, 'tarballs');
const REPO = REPO_URL;

type Exports = string | { [k: string]: Exports };
const isExports = (v: unknown): v is Exports => typeof v === 'string' || (isRecord(v) && Object.values(v).every(isExports));
export interface Pkg { dir: string; name: string; version: string; json: Json }


/** Public packages in dependency order (a package comes after everything it depends on). */
export function publicPackages(): Pkg[] {
  const all = readdirSync(join(ROOT, 'packages'))
    .filter((d) => existsSync(join(ROOT, 'packages', d, 'package.json')))
    .map((dir) => { const json = readJson(join(ROOT, 'packages', dir, 'package.json')); return { dir, name: textOf(json, 'name'), version: textOf(json, 'version'), json }; })
    .filter((p) => !p.json.private);
  const names = new Set(all.map((p) => p.name));
  const deps = (p: Pkg) => Object.keys({ ...jsonOf(p.json.dependencies), ...jsonOf(p.json.peerDependencies) }).filter((n) => names.has(n));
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

/** The framework wrappers inside @prismora/elements (src/<framework>/), each compiled with its own settings. */
export const WRAPPERS = ['react', 'vue', 'solid', 'svelte', 'angular'] as const;

/** A tool installed for a package: in its own node_modules when its version differs from the workspace's, else hoisted. */
const tool = (p: Pkg, rel: string) => [join(ROOT, 'packages', p.dir, 'node_modules', rel), join(ROOT, 'node_modules', rel)].find(existsSync);

/**
 * tsc for one package, or for one folder of it (`sub`: a framework wrapper with its tsconfig.<sub>.json). rootDir is
 * packages/ so imports of sibling packages compile without errors; only this package's (or folder's) output is kept
 * (siblings are dependencies, imported by name).
 */
function compileTs(p: Pkg, dist: string, sub?: string) {
  const own = join(ROOT, 'packages', p.dir, sub ? `tsconfig.${sub}.json` : 'tsconfig.json');
  const tmp = join(OUT, '.tsc', sub ? `${p.dir}-${sub}` : p.dir);
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const src = join(ROOT, 'packages', p.dir, 'src');
  const config = {
    extends: existsSync(own) ? own : join(ROOT, 'tsconfig.base.json'),
    compilerOptions: {
      noEmit: false, outDir: join(tmp, 'out'), rootDir: join(ROOT, 'packages'), declaration: true, sourceMap: false,
      declarationMap: false, noEmitOnError: true, types: ['bun'],
    },
    include: [sub ? join(src, sub) : src],
    exclude: ['**/*.test.ts', join(src, 'standalone.ts'), ...(sub || p.dir !== 'elements' ? [] : WRAPPERS.map((w) => join(src, w)))],
  };
  writeFileSync(join(tmp, 'tsconfig.json'), JSON.stringify(config, null, 2));
  run(['bun', '--bun', join(ROOT, 'node_modules/.bin/tsc'), '-p', join(tmp, 'tsconfig.json')]);
  cpSync(join(tmp, 'out', p.dir, 'src', sub ?? ''), sub ? join(dist, sub) : dist, { recursive: true });
}

function compileAngular(p: Pkg, dist: string) {
  // The package's own Angular (its lowest supported major), not the newer one the example app uses: an app's linker
  // rejects a library compiled with a newer Angular than its own.
  const ngc = tool(p, '.bin/ngc');
  if (!ngc) throw new Error('Angular compiler missing: run `bun install` (@angular/compiler-cli is a devDependency of packages/elements)');
  const tmp = join(OUT, '.ngc');
  rmSync(tmp, { recursive: true, force: true });
  mkdirSync(tmp, { recursive: true });
  const ng = (m: string) => tool(p, `@angular/${m}`) ?? join(ROOT, 'node_modules/@angular', m);
  writeFileSync(join(tmp, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2022', module: 'ES2022', moduleResolution: 'bundler', declaration: true, outDir: join(tmp, 'out'),
      // rootDir is packages/, as in compileTs: the entry re-exports the elements' types, so their sources are in the
      // program. Only this package's output is kept.
      rootDir: join(ROOT, 'packages'), experimentalDecorators: true, strict: true, skipLibCheck: true,
      lib: ['ES2022', 'DOM', 'DOM.Iterable'], types: [],
      paths: { '@angular/core': [ng('core')], '@angular/forms': [ng('forms')], '@prismora/elements': [join(ROOT, 'packages/elements/src/index.ts')] },
    },
    files: [join(ROOT, 'packages', p.dir, 'src/angular/index.ts')],
    // Partial compilation: the published format, linked by the app's Angular version at build time.
    angularCompilerOptions: { compilationMode: 'partial' },
  }, null, 2));
  run(['bun', '--bun', ngc, '-p', join(tmp, 'tsconfig.json')]);
  cpSync(join(tmp, 'out', p.dir, 'src/angular'), join(dist, 'angular'), { recursive: true });
}

function compileSvelte(p: Pkg, dist: string) {
  const bin = tool(p, '.bin/svelte-package');
  if (!bin) throw new Error('svelte-package missing: run `bun install` (@sveltejs/package is a devDependency of packages/elements)');
  run(['bun', '--bun', bin, '-i', 'src/svelte', '-o', join(dist, 'svelte'), '--tsconfig', 'tsconfig.svelte.json'], join(ROOT, 'packages', p.dir));
  // svelte-package takes the package's own imports for folders and writes "../components/*.ts/tag" for "#element/tag". They
  // stay as written: which file one leads to is up to the host that loads it (`imports` in package.json).
  for (const file of walk(join(dist, 'svelte'))) {
    const text = readFileSync(file, 'utf8');
    const own = text.replace(/(['"])(?:\.\.\/)+components\/\*\.ts\//g, '$1#element/');
    if (own !== text) writeFileSync(file, own);
  }
}

/** `./src/a/b.ts` → `./dist/a/b.js` (or `.d.ts`). */
const toDist = (v: string, ext: '.js' | '.d.ts') => v.replace(/^\.\/src\//, './dist/').replace(/\.ts$/, ext);

/**
 * Declarations for a stylesheet export. TypeScript 6 checks side-effect imports (`import '@prismora/elements/css/foundation.css'`),
 * and only some frameworks declare `*.css` for the app (Next.js 15 does not): with this, the import resolves anywhere.
 */
const STYLESHEET_TYPES = './dist/stylesheet.d.ts';

function mapExports(e: Exports): Exports {
  if (typeof e === 'string' && (e.endsWith('.css') || /^\.\/css\/(?:dist\/components|src)\/\*$/.test(e))) return { types: STYLESHEET_TYPES, default: e };
  if (typeof e === 'string') return e.startsWith('./src/') && e.endsWith('.ts') ? { types: toDist(e, '.d.ts'), default: toDist(e, '.js') } : e;
  const out: { [k: string]: Exports } = {};
  for (const [k, v] of Object.entries(e)) {
    if (typeof v === 'string' && k === 'types') out[k] = toDist(v, '.d.ts');
    else if (typeof v === 'string' && v.startsWith('./src/') && v.endsWith('.ts') && k !== '.' && !k.startsWith('./')) out[k] = toDist(v, '.js');
    else out[k] = mapExports(v);
  }
  return out;
}

// Bundled code travels without its dependency's LICENSE file. Read the exact versions selected
// by the workspace, including Lit's transitive packages under an isolated install.
function bundleNotices(dir: string): string | undefined {
  if (dir !== 'elements' && dir !== 'cli') return;
  const resolve = createRequire(join(ROOT, 'packages/elements/package.json'));
  const fromLit = createRequire(resolve.resolve('lit'));
  const folders = dir === 'elements'
    ? [dirname(resolve.resolve('lit')), dirname(fromLit.resolve('lit-html')), dirname(fromLit.resolve('lit-element'))]
    : ['@babel/parser', 'jsonc-parser'].map((name) => join(ROOT, 'packages/cli/node_modules', name));
  // Node may select a node/ or development/ entry rather than the browser entry.
  folders.push(dirname(resolve.resolve('@lit/reactive-element')));
  return folders.map((start) => {
    let folder = start;
    while (!existsSync(join(folder, 'package.json'))) {
      if (dirname(folder) === folder) throw new Error(`Missing package metadata for ${start}`);
      folder = dirname(folder);
    }
    const { name, version } = JSON.parse(readFileSync(join(folder, 'package.json'), 'utf8'));
    const file = readdirSync(folder).find((entry) => /^license(?:\.md|\.txt)?$/i.test(entry));
    if (!file) throw new Error(`Missing license for ${name}`);
    return `${name} ${version}\n\n${readFileSync(join(folder, file), 'utf8').trim()}\n`;
  }).join('\n');
}

function manifest(p: Pkg, version: string, names: Set<string>): Json {
  const j = structuredClone(p.json);
  for (const f of ['license', 'description'] as const) if (!j[f]) throw new Error(`${p.name}: package.json has no "${f}"`);
  j.version = version;
  for (const field of ['dependencies', 'peerDependencies'] as const) {
    if (!j[field]) continue;
    const deps = textEntries(j[field]);
    j[field] = deps;
    for (const [n, v] of Object.entries(deps)) if (v.startsWith('workspace:')) {
      if (!names.has(n)) throw new Error(`${p.name} depends on private ${n}`);
      deps[n] = p.name === 'create-prismora' ? version : `^${version}`;
    }
  }
  delete j.devDependencies;
  delete j.scripts;
  for (const names of ['exports', 'imports']) if (isExports(j[names]) && p.dir !== 'cli') j[names] = mapExports(j[names]);
  if (p.dir === 'cli') delete j.exports; // command-line tool only; nothing to import
  if (p.dir === 'mcp') j.bin = { 'prismora-mcp': './dist/bin.js' };
  // npm stores bin paths without a leading ./ (and warns when publishing otherwise).
  if (isRecord(j.bin)) j.bin = Object.fromEntries(Object.entries(textEntries(j.bin)).map(([k, v]) => [k, v.replace(/^\.\//, '')]));
  // Old resolvers (and the npm site) look at main/types.
  const dot = jsonOf(j.exports)['.'];
  if (isRecord(dot)) { j.types = dot.types; j.main = dot.default ?? dot.svelte; }
  if (Array.isArray(j.sideEffects)) j.sideEffects = [...new Set(textsOf(j.sideEffects).map((s) => s.startsWith('./src/') ? toDist(s, '.js') : s))];
  const keep = textsOf(j.files).filter((f) => f !== 'src' && f !== 'dist');
  if (p.dir === 'cli' || p.dir === 'elements') keep.push('THIRD-PARTY-LICENSES');
  j.files = p.name === 'create-prismora' ? keep : [...new Set(['dist', ...keep])];
  j.author = 'Aravind Kumar';
  j.homepage = SITE_URL;
  j.repository = { type: 'git', url: `git+${REPO}.git`, directory: `packages/${p.dir}` };
  j.bugs = { url: `${REPO}/issues` };
  j.keywords = [...new Set(['prismora', 'design-system', ...textsOf(j.keywords), ...KEYWORDS[p.dir] ?? []])];
  j.publishConfig = { access: 'public' };
  // Stable key order for a readable package.json on npm.
  const order = ['name', 'version', 'description', 'keywords', 'homepage', 'bugs', 'repository', 'license', 'author', 'type', 'main', 'types', 'svelte', 'bin', 'exports', 'imports', 'files', 'sideEffects', 'engines', 'dependencies', 'peerDependencies', 'peerDependenciesMeta', 'publishConfig'];
  return Object.fromEntries([...order.filter((k) => k in j).map((k) => [k, j[k]]), ...Object.entries(j).filter(([k]) => !order.includes(k))]);
}

const KEYWORDS: Record<string, string[]> = {
  elements: [
    'web-components', 'custom-elements', 'lit', 'ui', 'components', 'css', 'design-tokens', 'oklch', 'cascade-layers', 'theme', 'dark-mode',
    'color', 'contrast', 'apca', 'animation', 'easing', 'react', 'vue', 'svelte', 'solid-js', 'angular', 'forms',
  ],
  icons: ['icons', 'svg'], fonts: ['fonts', 'typography'], mcp: ['mcp', 'model-context-protocol', 'ai'], cli: ['cli'],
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
  } else if (p.dir === 'elements') {
    if (!existsSync(join(src, 'css/dist/prismora.css'))) throw new Error('Run `bun run build` first (CSS missing)');
    compileTs(p, dist);
    for (const w of WRAPPERS) {
      if (w === 'angular') compileAngular(p, dist);
      else if (w === 'svelte') compileSvelte(p, dist);
      else compileTs(p, dist, w);
    }
  } else if (p.name !== 'create-prismora') compileTs(p, dist);
  if (existsSync(dist) && p.dir !== 'cli') fixSpecifiers(dist);
  // Extra files the package lists besides src/dist (the fonts' css, the elements' manifests and css: sources and build).
  for (const f of textsOf(p.json.files)) {
    if (['src', 'dist', 'bin'].includes(f) || f.includes('*')) continue;
    if (existsSync(join(src, f))) cpSync(join(src, f), join(dest, f), { recursive: true });
  }
  if (p.dir === 'elements') {
    if (!existsSync(join(src, 'dist/prismora.standalone.js'))) throw new Error('Run `bun run build` first (standalone bundle missing)');
    for (const f of ['prismora.standalone.js', 'prismora.standalone.js.map']) cpSync(join(src, 'dist', f), join(dist, f));
    // The theme runtime for pages without a bundler: one self-contained file in place of tsc's module of the same name.
    if (!existsSync(join(src, 'dist/theme/browser.js'))) throw new Error('Run `bun run build` first (theme browser bundle missing)');
    cpSync(join(src, 'dist/theme/browser.js'), join(dist, 'theme/browser.js'));
  }
  if (p.dir === 'mcp') {
    const bin = join(dist, 'bin.js');
    writeFileSync(bin, `#!/usr/bin/env node\n${readFileSync(bin, 'utf8').replace(/^#!.*\n/, '')}`);
  }
  for (const f of ['README.md', 'LICENSE']) {
    const from = existsSync(join(src, f)) ? join(src, f) : join(ROOT, f);
    cpSync(from, join(dest, f));
  }
  const notices = bundleNotices(p.dir);
  if (notices) writeFileSync(join(dest, 'THIRD-PARTY-LICENSES'), notices);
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
  const [version] = versions;
  if (!version || versions.size !== 1) throw new Error(`Packages have different versions (${[...versions].join(', ')}): run bun tools/version.ts <version>`);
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
