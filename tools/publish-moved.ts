/**
 * The last release of each package that moved into @prismora/elements in 0.7 (docs/rfcs/0001-one-package.md). Each
 * one depends on @prismora/elements alone and its entry points re-export the new import paths, so an app that still
 * imports `@prismora/react` or `@prismora/css/foundation.css` keeps working; its README says where it went. Installs
 * print the deprecation once `npm deprecate` has run (by hand, with the messages in deprecations.json).
 *
 *   bun tools/publish-moved.ts [--out <dir>] [--version <x.y.z>] [--release <tag>]
 *
 * It only writes the packages (default `.publish/moved/@prismora/<name>/`), `deprecations.json` and `deprecate.sh`
 * (the `npm deprecate` of each, to run by hand once they are on npm). It publishes
 * nothing: the release workflow does, once (.github/workflows/release.yml skips versions already on npm). The version
 * is MOVED_IN (packages/cli/src/moved.ts), so every later release writes the same packages and publishes none.
 * `--release v0.6.1` writes nothing for a release before MOVED_IN.
 *
 * How the old paths keep resolving, with a bundler and without one:
 * - JavaScript: `export * from '@prismora/elements/<sub>'` (types the same). The theme's browser build is for pages
 *   without a bundler, so it re-exports the new file by its relative path (`../../elements/dist/theme/browser.js`),
 *   which a browser follows from node_modules and from a CDN (unpkg, jsDelivr) alike.
 * - CSS: every file the old package had (`dist/*.css`, `dist/components/*.css`, `src/**`) is one
 *   `@import url("../../elements/css/…")` of the same file in @prismora/elements: bundlers, `<link>` tags into
 *   node_modules and CDNs follow a relative URL, where a package name only resolves through a bundler. The styles
 *   are the app's own @prismora/elements, never a second copy.
 * The dependency is `>=` the version, not `^`: a later @prismora/elements of the app satisfies it, so no second copy
 * of the elements is installed beside it (two copies define each tag twice).
 */
import { copyFileSync, existsSync, mkdirSync, readdirSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { MOVED, MOVED_IN, movedMessage } from '../packages/cli/src/moved';

const ROOT = join(import.meta.dir, '..');
const ELEMENTS = join(ROOT, 'packages/elements');
const REPO = 'https://github.com/axxra/prismora';

export interface MovedPackage {
  name: string;
  /** Old entry (`.`, `./browser`, `./components/*`) → the import path that replaces it. */
  entries: Readonly<Record<string, string>>;
  /** The `npm deprecate` message. */
  message: string;
}

/** The packages that moved, sorted by name. */
export function movedPackages(): MovedPackage[] {
  return Object.entries(MOVED).map(([name, entries]) => ({ name, entries, message: movedMessage(name) })).sort((a, b) => a.name.localeCompare(b.name));
}

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? walk(join(dir, f)).map((x) => `${f}/${x}`) : [f]));
/** A relative URL from a file of the old package (at `node_modules/@prismora/<name>/<file>`) to a file of @prismora/elements. */
const toElements = (file: string, target: string) => relative(dirname(join('node_modules/@prismora/x', file)), join('node_modules/@prismora/elements', target)).replaceAll('\\', '/');
/** A stylesheet of the old package: the same file of @prismora/elements, by a relative URL. */
const cssImport = (file: string, target: string) => `/* Moved into @prismora/elements (${target}). */\n@import url("${toElements(file, target)}");\n`;

/** The files of one moved package, by path. `cssDir` is the built CSS of @prismora/elements (its css/ folder). */
export function packageFiles(m: MovedPackage, version: string, cssDir = join(ELEMENTS, 'css')): Record<string, string> {
  const files: Record<string, string> = {};
  const exports: Record<string, unknown> = {};
  const sub = (entry: string) => `${m.name}${entry === '.' ? '' : entry.slice(1)}`;
  if (m.name === '@prismora/css') {
    // The old package's files, at the same paths: dist/ (built, flat) and src/ (the sources with comments).
    for (const dir of ['dist', 'src']) {
      for (const f of walk(join(cssDir, dir)).filter((x) => x.endsWith('.css'))) files[`${dir}/${f}`] = cssImport(`${dir}/${f}`, `css/${dir}/${f}`);
    }
    // TypeScript checks side-effect imports: the declaration of a stylesheet (as tools/pack.ts writes for elements).
    files['dist/stylesheet.d.ts'] = '// A stylesheet: importing it adds its CSS to the page and exports nothing.\nexport {};\n';
    for (const entry of Object.keys(m.entries)) {
      if (entry === './components/*') exports[entry] = './dist/components/*';
      else if (entry === './src/*') exports[entry] = './src/*';
      else exports[entry] = { types: './dist/stylesheet.d.ts', default: entry === '.' ? './dist/prismora.css' : `./dist${entry.slice(1)}` };
    }
  } else {
    for (const [entry, target] of Object.entries(m.entries)) {
      const f = entry === '.' ? 'index' : entry.slice(2).replaceAll('/', '-');
      const js = target === '@prismora/elements/theme/browser' ? toElements(`dist/${f}.js`, 'dist/theme/browser.js') : target;
      files[`dist/${f}.js`] = `export * from '${js}';\n`;
      files[`dist/${f}.d.ts`] = `export * from '${target}';\n`;
      const conditions = { types: `./dist/${f}.d.ts`, ...(m.name === '@prismora/svelte' ? { svelte: `./dist/${f}.js` } : {}), default: `./dist/${f}.js` };
      exports[entry] = conditions;
    }
  }
  const css = m.name === '@prismora/css';
  const pkg = {
    name: m.name,
    version,
    description: m.message,
    keywords: ['prismora', 'deprecated'],
    homepage: 'https://www.prismora.design/docs/upgrading',
    bugs: { url: `${REPO}/issues` },
    repository: { type: 'git', url: `git+${REPO}.git`, directory: 'packages/elements' },
    license: 'MIT',
    author: 'Aravind Kumar',
    type: 'module',
    ...(css ? {} : { main: './dist/index.js', types: './dist/index.d.ts' }),
    ...(m.name === '@prismora/svelte' ? { svelte: './dist/index.js' } : {}),
    exports,
    files: css ? ['dist', 'src'] : ['dist'],
    sideEffects: css ? ['*.css'] : false,
    dependencies: { '@prismora/elements': `>=${version}` },
    publishConfig: { access: 'public' },
  };
  files['package.json'] = `${JSON.stringify(pkg, null, 2)}\n`;
  const rows = Object.entries(m.entries).map(([entry, target]) => `| \`${sub(entry)}\` | \`${target}\` |`);
  files['README.md'] = `# ${m.name}

**Moved into [\`@prismora/elements\`](https://www.npmjs.com/package/@prismora/elements).** Prismora is one package
since 0.7 ([why](${REPO}/blob/main/docs/rfcs/0001-one-package.md)). This last release only re-exports the new import
path, so apps keep working; it gets no updates.

| Before | Import instead |
| --- | --- |
${rows.join('\n')}

Then remove \`${m.name}\` from your \`package.json\`: \`@prismora/elements\` has the elements, the CSS, the theme and
every framework's wrapper. \`npx @prismora/cli doctor\` lists what is left to change, and the
[upgrade guide](https://www.prismora.design/docs/upgrading) has every path.
`;
  return files;
}

const newer = (a: string, b: string) => {
  const [x, y] = [a, b].map((v) => v.replace(/^v/, '').split('-')[0]!.split('.').map(Number));
  for (let i = 0; i < 3; i++) if ((x![i] ?? 0) !== (y![i] ?? 0)) return (x![i] ?? 0) > (y![i] ?? 0);
  return false;
};

/** Writes every moved package into `out`, with deprecations.json; returns their names. */
export function writeMoved(out: string, version: string, cssDir = join(ELEMENTS, 'css')): string[] {
  if (!existsSync(join(cssDir, 'dist/prismora.css'))) throw new Error('Run `bun run build` first: the moved @prismora/css mirrors the built CSS of @prismora/elements');
  rmSync(out, { recursive: true, force: true });
  const moved = movedPackages();
  for (const m of moved) {
    const dir = join(out, m.name);
    for (const [f, text] of Object.entries(packageFiles(m, version, cssDir))) {
      mkdirSync(dirname(join(dir, f)), { recursive: true });
      writeFileSync(join(dir, f), text);
    }
    copyFileSync(join(ROOT, 'LICENSE'), join(dir, 'LICENSE'));
  }
  const deprecations = moved.map((m) => ({ name: m.name, version, message: m.message }));
  writeFileSync(join(out, 'deprecations.json'), `${JSON.stringify(deprecations, null, 2)}\n`);
  // Every version of each, so an install of an older one prints it too. Run by hand after `npm login`.
  writeFileSync(join(out, 'deprecate.sh'), `#!/bin/sh\nset -e\n${deprecations.map((d) => `npm deprecate '${d.name}@<=${d.version}' "${d.message}"`).join('\n')}\n`);
  return moved.map((m) => m.name);
}

if (import.meta.main) {
  const flag = (name: string): string | undefined => {
    const i = process.argv.indexOf(name);
    return i > 0 ? process.argv[i + 1] : undefined;
  };
  const out = resolve(flag('--out') ?? join(ROOT, '.publish', 'moved'));
  const version = flag('--version') ?? MOVED_IN;
  const release = flag('--release');
  if (release && newer(MOVED_IN, release)) {
    console.log(`${release} is before ${MOVED_IN}, the release that moved the packages into @prismora/elements: nothing to write.`);
    rmSync(out, { recursive: true, force: true });
  } else {
    const names = writeMoved(out, version);
    console.log(`Wrote ${names.length} moved packages at ${version} into ${out} (nothing published): ${names.join(', ')}`);
  }
}
