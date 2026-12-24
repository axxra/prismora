/**
 * Checks the staged packages in .publish/ the way a consumer meets them, without installing anything:
 *
 * 1. Import: every JavaScript entry of every package is imported in Node (or Bun when Node is not on PATH; set
 *    PRISMORA_NODE to choose). There is no DOM there, so this is what a server-rendered app does at startup:
 *    a top-level `document` or `customElements` use fails here, as does an import without its file extension.
 *    Node cannot import a .svelte file: every import that stands in one has to lead to a file.
 * 2. Types: a file that imports every package is type-checked with `skipLibCheck: false`. Declarations that only
 *    compile in this repo (a missing `@ts-ignore`, a path to a source file) fail here.
 *
 * Run by `bun run pack`; alone: `bun tools/check-packed.ts` after a pack.
 */
import { existsSync, mkdirSync, readFileSync, readdirSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import type { Pkg } from './pack';

const ROOT = join(import.meta.dir, '..');
const OUT = join(ROOT, '.publish');
const NM = join(OUT, 'node_modules');

/** Not importable in plain Node: fonts (styles only), the CLI bin. */
const NO_IMPORT = new Set(['fonts', 'cli', 'create-prismora']);
/** Entries that start something when imported, or that plain Node cannot import: .svelte files, Angular's partial output. */
const SKIP_ENTRY = new Set(['@prismora/mcp', '@prismora/elements/svelte', '@prismora/elements/angular']);
/** Subpaths with code of their own, type-checked as a consumer imports them (besides each package's main entry). */
const TYPED_SUBPATHS = ['@prismora/elements/tokens', '@prismora/elements/color', '@prismora/elements/motion', '@prismora/elements/theme', '@prismora/elements/theme/browser', '@prismora/elements/react', '@prismora/elements/vue', '@prismora/elements/solid'];

function link(name: string, target: string) {
  const at = join(NM, name);
  if (existsSync(at)) return;
  mkdirSync(dirname(at), { recursive: true });
  symlinkSync(target, at, 'dir');
}

/** .publish/node_modules: the staged packages by name, plus their third-party dependencies from the workspace. */
function linkModules(pkgs: Pkg[]) {
  rmSync(NM, { recursive: true, force: true });
  const missing: string[] = [];
  for (const p of pkgs) link(p.name, join(OUT, p.dir));
  for (const p of pkgs) {
    const staged = JSON.parse(readFileSync(join(OUT, p.dir, 'package.json'), 'utf8')) as { dependencies?: object | undefined; peerDependencies?: object };
    for (const dep of Object.keys({ ...staged.dependencies, ...staged.peerDependencies })) {
      if (dep.startsWith('@prismora/')) continue;
      const from = [join(ROOT, 'packages', p.dir, 'node_modules', dep), join(ROOT, 'examples/angular/node_modules', dep), join(ROOT, 'node_modules', dep)].find(existsSync);
      if (from) link(dep, realpathSync(from)); else missing.push(`${p.name} → ${dep}`);
    }
  }
  // Types the wrappers' declarations refer to.
  for (const [name, dir] of [['@types/react', 'elements'], ['csstype', 'elements']] as const) {
    const from = [join(ROOT, 'packages', dir, 'node_modules', name), join(ROOT, 'node_modules', name)].find(existsSync);
    if (from) link(name, realpathSync(from));
  }
  return missing;
}

/** Import specifiers of a staged package: every export whose target is a .js file (`./*` patterns are expanded). */
function entries(p: Pkg): string[] {
  const json = JSON.parse(readFileSync(join(OUT, p.dir, 'package.json'), 'utf8')) as { exports?: Record<string, unknown> | undefined };
  const specs: string[] = [];
  const target = (v: unknown): string | undefined => (typeof v === 'string' ? v : v && typeof v === 'object' ? target((v as Record<string, unknown>).default ?? (v as Record<string, unknown>).import) : undefined);
  for (const [key, value] of Object.entries(json.exports ?? {})) {
    const file = target(value);
    if (!file?.endsWith('.js')) continue;
    if (!key.includes('*')) { specs.push(key === '.' ? p.name : `${p.name}/${key.slice(2)}`); continue; }
    const [before, after] = file.split('*') as [string, string];
    const dir = join(OUT, p.dir, before);
    if (!existsSync(dir)) continue;
    for (const f of readdirSync(dir)) if (f.endsWith(after)) specs.push(`${p.name}/${key.slice(2).replaceAll('*', f.slice(0, -after.length))}`);
  }
  return specs.filter((s) => !SKIP_ENTRY.has(s));
}

/** The imports in the .svelte files of a folder, and those among them that lead nowhere. */
export function svelteImports(dir: string): { count: number; lost: string[] } {
  const all = readdirSync(dir).filter((file) => file.endsWith('.svelte')).flatMap((file) =>
    [...readFileSync(join(dir, file), 'utf8').matchAll(/^(?:<script[^>]*>)?\s*import\s(?:[^'"]*\sfrom\s*)?\s*['"]([^'"]+)['"]/gm)].flatMap(([, name]) => (name ? [{ file, name }] : [])));
  const lost = all.filter(({ name }) => { try { return !Bun.resolveSync(name, dir); } catch { return true; } });
  return { count: all.length, lost: lost.map(({ file, name }) => `${file}: ${name}`) };
}

export async function checkPacked(pkgs: Pkg[]) {
  const missing = linkModules(pkgs);
  const specs = pkgs.filter((p) => !NO_IMPORT.has(p.dir)).flatMap(entries);

  // 1. Import everything where there is no DOM.
  const script = join(OUT, '.check-import.mjs');
  writeFileSync(script, `const specs = ${JSON.stringify(specs)};
if (typeof document !== 'undefined') throw new Error('expected a runtime without a DOM');
const failed = [];
for (const s of specs) { try { await import(s); } catch (e) { failed.push(s + ': ' + (e && e.message ? e.message.split('\\n')[0] : e)); } }
if (failed.length) { console.error(failed.join('\\n')); process.exit(1); }
`);
  const node = process.env.PRISMORA_NODE ?? Bun.which('node') ?? process.execPath;
  const imp = Bun.spawnSync([node, script], { cwd: OUT, stdout: 'pipe', stderr: 'pipe' });
  if (imp.exitCode !== 0) throw new Error(`Staged packages failed to import without a DOM (${node}):\n${imp.stderr.toString()}${imp.stdout.toString()}`);
  console.log(`✓ ${specs.length} entries import without a DOM (${node.includes('bun') ? 'bun' : 'node'})`);
  const svelte = svelteImports(join(OUT, 'elements/dist/svelte'));
  if (!svelte.count || svelte.lost.length) throw new Error(`Imports in the staged .svelte files lead nowhere:\n${svelte.lost.join('\n') || 'none found'}`);
  console.log(`✓ ${svelte.count} imports in .svelte files lead to a file`);

  // The npm and Bun create commands must run the same init implementation as the packaged CLI.
  for (const runtime of new Set([node, process.execPath])) {
    const args = ['--framework', 'html', '--dry-run', '--json'];
    const preview = (bin: string, command: string[]) => {
      const r = Bun.spawnSync([runtime, join(OUT, bin), ...command, ...args], { cwd: OUT, stdout: 'pipe', stderr: 'pipe' });
      if (r.exitCode !== 0) throw new Error(`${bin} failed in ${runtime}: ${r.stderr.toString()}`);
      return r.stdout.toString();
    };
    const output = preview('create-prismora/bin.js', []);
    if (output !== preview('cli/bin/prismora.js', ['init']) || JSON.parse(output).dryRun !== true) {
      throw new Error(`create-prismora and prismora init disagree in ${runtime}`);
    }
  }

  // 2. Strict type check of a consumer.
  const typed = [...pkgs.filter((p) => !NO_IMPORT.has(p.dir) && p.dir !== 'mcp').map((p) => p.name), ...TYPED_SUBPATHS];
  const dir = join(OUT, '.check-types');
  rmSync(dir, { recursive: true, force: true });
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'consumer.ts'), `import '@prismora/elements/css/base.css';
import '@prismora/elements/css/layout.css';
import '@prismora/elements/css/components/button.css';
import '@prismora/elements/css/src/base.css';
${typed.map((name, i) => `import * as p${i} from '${name}';`).join('\n')}\nexport const all = [${typed.map((_, i) => `p${i}`).join(', ')}];\n`);
  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({
    compilerOptions: {
      target: 'ES2023', module: 'ESNext', moduleResolution: 'bundler', lib: ['ES2023', 'DOM', 'DOM.Iterable'], strict: true, noEmit: true,
      skipLibCheck: false, noUncheckedSideEffectImports: true, types: [], jsx: 'preserve',
    },
    files: ['consumer.ts'],
  }, null, 2));
  const tsc = Bun.spawnSync(['bun', '--bun', join(ROOT, 'node_modules/.bin/tsc'), '-p', join(dir, 'tsconfig.json')], { cwd: dir, stdout: 'pipe', stderr: 'pipe' });
  // Only errors in our own declarations count: third-party .d.ts files are checked too with skipLibCheck off.
  const errors = `${tsc.stdout.toString()}${tsc.stderr.toString()}`.split('\n').filter((l) => /error TS/.test(l));
  const ours = errors.filter((l) => !/node_modules\/(?!@prismora\/)/.test(l.split('(')[0]!) || l.startsWith('consumer.ts'));
  if (ours.length) throw new Error(`Staged declarations fail a strict type check (skipLibCheck: false):\n${ours.slice(0, 30).join('\n')}`);
  console.log(`✓ ${typed.length} entries type-check with skipLibCheck off${errors.length ? ` (${errors.length} errors in third-party types ignored)` : ''}`);
  if (missing.length) console.log(`  note: not linked (not installed in the workspace): ${missing.join(', ')}`);
  rmSync(dir, { recursive: true, force: true });
  rmSync(script, { force: true });
  rmSync(NM, { recursive: true, force: true });
}

if (import.meta.main) {
  const { publicPackages } = await import('./pack');
  await checkPacked(publicPackages());
}
