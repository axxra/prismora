/**
 * What the CLI writes over. A file that a person wrote is never replaced: the command stops before it writes
 * anything, names the file and says how to choose another path. With --force the file is replaced and a copy of it
 * stays next to it. What the CLI itself generated is written again without a question.
 */
import { EXPORT_FORMATS, exportTheme, figmaLibrary } from '@prismora/elements/theme';
import { describe, expect, test } from 'bun:test';
import { existsSync, readdirSync, symlinkSync } from 'node:fs';
import { join } from 'node:path';
import { loses } from '../src/files';
import { HTML, cli, doctor, init, pkg, read, tree, workspace, write } from './workspace';

const { project } = workspace('files');

const OWN_CSS = '/* Shop styles, written by hand */\n.checkout-form { display: grid; }\n.price-tag { color: tomato; }\n';
const CONFIG = "import { defineTheme } from '@prismora/elements/theme';\n\n// The colour of our logo.\nexport default defineTheme({ seed: '#16a34a' });\n";
const app = (name: string, files: Record<string, string> = {}) => project(name, {
  'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': "import './index.css';\n", 'src/index.css': OWN_CSS, ...files,
});
/** Runs a command that must stop: the file and the way out are named, and no file changed. */
function stops(dir: string, args: string[], ...says: string[]) {
  const before = tree(dir);
  const r = cli(dir, args);
  expect(r.code, `${args.join(' ')}\n${r.out}${r.err}`).toBe(1);
  for (const text of says) expect(r.err).toContain(text);
  expect(tree(dir)).toEqual(before);
  return r;
}
function runs(dir: string, args: string[]) {
  const r = cli(dir, args);
  expect(r.code, `${args.join(' ')}\n${r.err}`).toBe(0);
  return r;
}

describe('a place outside the project', () => {
  const settings = (value: object) => ({ 'prismora.json': JSON.stringify(value), 'prismora.theme.json': '{ "seed": "#16a34a" }' });
  test('that prismora.json names is left alone', () => {
    const dir = app('outside', settings({ css: '../elsewhere/theme.css', pages: '../elsewhere/pages' }));
    stops(dir, ['theme', 'build'], '../elsewhere/theme.css is outside the project', '"css" in prismora.json');
    stops(dir, ['add', 'pricing', '--write'], 'outside the project');
    stops(dir, ['theme', 'build', '--force'], 'outside the project');
    expect(existsSync(join(dir, '../elsewhere'))).toBe(false);
  });
  test('behind a link is left alone', () => {
    const dir = app('outside-link', settings({ css: 'styles/theme.css' }));
    const other = app('outside-link-other');
    symlinkSync(join(other, 'src'), join(dir, 'styles'));
    const r = cli(dir, ['theme', 'build']);
    expect([r.code, existsSync(join(other, 'src/theme.css'))]).toEqual([1, false]);
  });
  for (const [name, links] of [
    ['a link', { 'theme.css': '../OTHER/new.css' }],
    ['a chain of links', { 'theme.css': 'one.css', 'one.css': 'two.css', 'two.css': '../OTHER/new.css' }],
    ['a linked folder', { styles: '../OTHER/new' }],
  ] as const) test(`that is not there yet, behind ${name}, is left alone`, () => {
    const id = `outside-new-${name.replaceAll(' ', '-')}`;
    const dir = app(id, settings({ css: 'styles' in links ? 'styles/theme.css' : 'theme.css' }));
    const other = app(`${id}-other`);
    for (const [link, target] of Object.entries(links)) symlinkSync(target.replace('OTHER', `${id}-other`), join(dir, link));
    const before = tree(other);
    for (const force of [[], ['--force']]) {
      const r = cli(dir, ['theme', 'build', ...force]);
      expect([r.code, r.err.includes('is outside the project')]).toEqual([1, true]);
    }
    expect(tree(other)).toEqual(before);
  });
  test('links that lead in a circle are named', () => {
    const dir = app('outside-circle', settings({ css: 'theme.css' }));
    symlinkSync('other.css', join(dir, 'theme.css'));
    symlinkSync('theme.css', join(dir, 'other.css'));
    for (const args of [[], ['--force'], ['-o', 'other.css']]) {
      const r = cli(dir, ['theme', 'build', ...args]);
      expect([r.code, r.err.includes('leads in a circle'), r.err.includes('pass --force')]).toEqual([1, true, false]);
    }
  });
  test('gets no copy of a file that --force replaces', () => {
    const dir = app('outside-copy', { ...settings({ css: 'theme.css' }), 'theme.css': 'a { color: red }\n' });
    const other = app('outside-copy-other');
    symlinkSync('../outside-copy-other/new.css', join(dir, 'theme.css.bak'));
    runs(dir, ['theme', 'build', '--force']);
    expect([existsSync(join(other, 'new.css')), read(dir, 'theme.css.bak2')]).toEqual([false, 'a { color: red }\n']);
  });
  test('is written through a link that the command names, and a link inside the project is followed', () => {
    const dir = app('outside-named-link', settings({ css: 'inside.css' }));
    const other = app('outside-named-link-other');
    symlinkSync('../outside-named-link-other/new.css', join(dir, 'theme.css'));
    symlinkSync('real.css', join(dir, 'inside.css'));
    runs(dir, ['theme', 'build', '-o', 'theme.css']);
    expect(read(other, 'new.css')).toStartWith('/* Prismora theme:');
    runs(dir, ['theme', 'build']);
    expect(read(dir, 'real.css')).toStartWith('/* Prismora theme:');
  });
  test('is written when the command names it, or when it is a part of the same workspace', () => {
    const root = app('outside-workspace', { 'package.json': '{ "workspaces": ["apps/*"] }', ...Object.fromEntries(Object.entries(settings({ css: '../../shared/theme.css' })).map(([file, text]) => [`apps/shop/${file}`, text])) });
    runs(join(root, 'apps/shop'), ['theme', 'build']);
    expect(read(root, 'shared/theme.css')).toStartWith('/* Prismora theme:');
    const dir = app('outside-named', settings({}));
    runs(dir, ['theme', 'build', '-o', '../outside-named.css']);
  });
});

describe('prismora init and a stylesheet that is there', () => {
  const INIT = ['init', '--no-install'];
  for (const [name, args, files] of [
    ['with --yes', ['--yes', '--css', 'src/index.css'], {}],
    ['with --json', ['--yes', '--json', '--css', 'src/index.css'], {}],
    ['in a dry run', ['--dry-run', '--css', 'src/index.css'], {}],
    ['beside a theme config', ['--yes', '--css', 'src/index.css'], { 'prismora.theme.ts': CONFIG }],
    ['when prismora.json names it', ['--yes'], { 'prismora.json': '{ "css": "src/index.css" }\n' }],
  ] as const) {
    test(`stops ${name}`, () => {
      const r = stops(app(`init ${name}`, files), [...INIT, ...args], 'src/index.css', '--css <file>', '--force');
      expect(r.out).toBe('');
    });
  }

  test('asks for another path', () => {
    const dir = app('init-asks');
    const flags = ['--framework', 'react', '--seed', '#0ea5e9', '--surface', 'flat', '--radius', '8', '--density', '1', '--font', 'system', '--mode', 'system', '--mobile', 'web', '--no-agents', '--mcp', 'none'];
    // The path (the app's stylesheet, a folder, then a free one), the wiring, the confirmation.
    const r = cli(dir, [...INIT, ...flags], { input: 'src/index.css\nsrc\nsrc/theme.css\ny\ny\n', env: { PRISMORA_INTERACTIVE: '1' } });
    expect(r.code, r.err).toBe(0);
    expect(r.err).toContain('src/index.css already exists');
    expect(r.err).toContain('src is a folder');
    expect(read(dir, 'src/index.css')).toBe(OWN_CSS);
    expect(read(dir, 'src/theme.css')).toStartWith('/* Prismora theme:');
    expect(JSON.parse(read(dir, 'prismora.json')).css).toBe('src/theme.css');
  });

  test('stops before the questions when a flag names it', () => {
    const r = cli(app('init-flag'), [...INIT, '--css', 'src/index.css'], { input: '', env: { PRISMORA_INTERACTIVE: '1' } });
    expect(r.code).toBe(1);
    expect(r.err).not.toContain('Which framework');
  });

  test('--force replaces it and keeps a copy, which a second --force does not replace', () => {
    const dir = app('init-force');
    const plan = JSON.parse(cli(dir, [...INIT, '--dry-run', '--json', '--force', '--css', 'src/index.css']).out);
    const change = { type: 'edit', file: 'src/index.css', backup: 'src/index.css.bak' };
    expect(plan.changes.find((c: { file?: string }) => c.file === 'src/index.css')).toMatchObject(change);
    expect(read(dir, 'src/index.css')).toBe(OWN_CSS);
    expect(init(dir, ['--force', '--css', 'src/index.css']).changes.find((c) => c.file === 'src/index.css')).toMatchObject(change);
    expect(read(dir, 'src/index.css')).toStartWith('/* Prismora theme:');
    expect(read(dir, 'src/index.css.bak')).toBe(OWN_CSS);
    write(dir, 'src/index.css', '.second {}\n');
    expect(runs(dir, [...INIT, '--yes', '--force']).err).toContain('src/index.css.bak2');
    expect(read(dir, 'src/index.css.bak')).toBe(OWN_CSS);
    expect(read(dir, 'src/index.css.bak2')).toBe('.second {}\n');
    // The theme is generated now: a later run needs no --force and makes no copy.
    write(dir, 'prismora.theme.ts', CONFIG);
    expect(init(dir).changes.find((c) => c.file === 'src/index.css')?.backup).toBeUndefined();
    expect(Object.keys(tree(dir)).filter((file) => file.includes('.bak'))).toEqual(['src/index.css.bak', 'src/index.css.bak2']);
  });

  test('a theme that came from a link is not replaced by the default one', () => {
    const dir = app('init-imported');
    runs(dir, ['theme', 'generate', '--seed', '#e11d48', '-o', 'src/prismora.theme.css']);
    stops(dir, [...INIT, '--yes'], 'src/prismora.theme.css', '--css <file>', '--force');
  });

  test('an empty file is free', () => {
    const dir = app('init-empty', { 'src/theme.css': '\n' });
    init(dir, ['--css', 'src/theme.css']);
    expect(read(dir, 'src/theme.css')).toStartWith('/* Prismora theme:');
  });
});

describe('the theme commands', () => {
  test('rules that a person added below the generated ones are not lost', () => {
    const dir = app('added');
    init(dir);
    write(dir, 'src/prismora.theme.css', `${read(dir, 'src/prismora.theme.css')}\n.own { color: red; }\n`);
    stops(dir, ['theme', 'build'], 'src/prismora.theme.css', '--force');
    stops(dir, ['init', '--yes', '--no-install'], 'src/prismora.theme.css', '--force');
    runs(dir, ['theme', 'build', '--force']);
    expect(read(dir, 'src/prismora.theme.css.bak')).toContain('.own { color: red; }');
  });

  test('a theme config is never replaced without --force', () => {
    const dir = app('config', { 'prismora.theme.ts': CONFIG });
    const link: string = JSON.parse(runs(dir, ['theme', 'generate', '--seed', '#0ea5e9', '--json']).out).shareUrl;
    for (const command of [['generate', '--seed', '#0ea5e9'], ['import', link]]) {
      const args = ['theme', ...command, '--config', 'prismora.theme.ts'];
      // Both files are checked before either is written, and nothing is printed as if it had worked.
      stops(dir, [...args, '-o', 'out.css'], 'prismora.theme.ts already exists', '--config <file>', '--force');
      expect(stops(dir, args).out).toBe('');
      runs(dir, [...args, '--force']);
      expect(read(dir, 'prismora.theme.ts')).toContain('"#0ea5e9"');
      expect(read(dir, 'prismora.theme.ts.bak')).toBe(CONFIG);
      // The same config again is no loss.
      runs(dir, args);
      write(dir, 'prismora.theme.ts', CONFIG);
    }
    stops(dir, ['theme', 'export', '--format', 'ts', '-o', 'prismora.theme.ts'], 'prismora.theme.ts already exists');
    const json = project('config-json', { 'prismora.theme.json': '{ "seed": "#16a34a",\n  "name": "ours" }\n' });
    stops(json, ['theme', 'export', '--format', 'json', '-o', 'prismora.theme.json'], 'prismora.theme.json already exists');
  });

  test('a .json config is written as JSON', () => {
    const dir = project('json-name', {});
    runs(dir, ['theme', 'generate', '--seed', '#0ea5e9', '--config', 'theme.json', '-o', 'a.css']);
    expect(JSON.parse(read(dir, 'theme.json')).seed).toBe('#0ea5e9');
    runs(dir, ['theme', 'build', 'theme.json', '-o', 'b.css']);
    expect(read(dir, 'b.css')).toBe(read(dir, 'a.css'));
  });

  const TOKENS = '{ "space": { "sm": { "$type": "dimension", "$value": { "value": 4, "unit": "px" } } } }\n';
  const own = (filename: string) => (filename.endsWith('.json') ? TOKENS : OWN_CSS);
  const formats = EXPORT_FORMATS.filter((format) => format.id !== 'ts');

  test('every export replaces an earlier one of its kind, and nothing else', () => {
    const [before, after] = [{ seed: '#16a34a' }, { seed: '#e11d48', name: 'a */ b', themes: { 'High contrast': { seed: '#111' } } }];
    const dir = project('kinds', { empty: '\n', ...Object.fromEntries(formats.flatMap(({ id, filename }) => [[filename, exportTheme(before, id)], [`own-${filename}`, own(filename)]])) });
    for (const { id } of formats) {
      const lost = [...formats.flatMap(({ filename }) => [filename, `own-${filename}`]), 'empty', 'missing']
        .filter((file) => loses({ file: join(dir, file), content: exportTheme(after, id), generated: true }));
      expect(lost, id).toEqual(formats.flatMap(({ id: other, filename }) => [...(other === id ? [] : [filename]), `own-${filename}`]));
    }
  });

  for (const [id, filename] of [['scss', '_prismora.scss'], ['dtcg', 'prismora.tokens.json']] as const) {
    test(`theme export --format ${id} runs again after a change of the theme`, () => {
      const dir = project(`export-${id}`, { 'prismora.theme.ts': CONFIG, [`own-${filename}`]: own(filename) });
      const args = ['theme', 'export', '--format', id, '-o'];
      runs(dir, [...args, filename]);
      const first = read(dir, filename);
      write(dir, 'prismora.theme.ts', CONFIG.replace('#16a34a', '#e11d48'));
      runs(dir, [...args, filename]);
      expect(read(dir, filename)).not.toBe(first);
      stops(dir, [...args, `own-${filename}`], `own-${filename} already exists`, '-o <file>', '--force');
      runs(dir, [...args, `own-${filename}`, '--force']);
      expect(read(dir, `own-${filename}.bak`)).toBe(own(filename));
      expect(stops(dir, [...args, '.', '--force'], '. is a folder', '-o <file>').err).not.toContain('pass --force');
    });
  }

  test('theme export --format figma writes a file per mode to a folder, again after a change of the theme', () => {
    const dir = project('export-figma', { 'prismora.theme.ts': CONFIG });
    const args = ['theme', 'export', '--format', 'figma', '-o'];
    expect(runs(dir, [...args, 'figma']).err).toContain('drag these files into one collection');
    const files = readdirSync(join(dir, 'figma')).sort();
    expect(files).toEqual([...figmaLibrary({ seed: '#16a34a' }).keys()].sort());
    const first = read(dir, 'figma/default-dark.tokens.json');
    expect(JSON.parse(first).accent['9']).toMatchObject({ $type: 'color', $value: { colorSpace: 'srgb' } });
    write(dir, 'prismora.theme.ts', CONFIG.replace('#16a34a', '#e11d48'));
    runs(dir, [...args, 'figma']);
    expect(read(dir, 'figma/default-dark.tokens.json')).not.toBe(first);
    write(dir, 'figma/default-dark.tokens.json', '{ "mine": true }');
    stops(dir, [...args, 'figma'], 'default-dark.tokens.json already exists', '-o <folder>');
    // One file is for other tools, and says so.
    expect(runs(dir, [...args, 'colours.json']).err).toContain('name a folder');
    expect(JSON.parse(read(dir, 'colours.json')).collection).toBe('Prismora');
  });

  test('a theme file of an earlier release, of a Windows checkout or run through a formatter is known', () => {
    const dir = project('earlier', { 'prismora.theme.ts': CONFIG });
    runs(dir, ['theme', 'build', '-o', 'theme.css']);
    const built = read(dir, 'theme.css');
    for (const text of [
      built.replace('generated by @prismora/elements/theme', 'generated by @prismora/theme'),
      built.replaceAll('\n', '\r\n'),
      built.replaceAll(/^( {2})+/gm, (indent) => '\t'.repeat(indent.length / 2)),
    ]) {
      expect(text).not.toBe(built);
      write(dir, 'theme.css', text);
      runs(dir, ['theme', 'build', '-o', 'theme.css']);
      expect(read(dir, 'theme.css')).toBe(built);
    }
  });
});

describe('the files of the app that init adds lines to', () => {
  const BASE = "import '@prismora/elements/css/foundation-core.css';\n";
  const layout = (html: string, top = '') => `${top}import { fonts } from './fonts';\n\nexport default function RootLayout({ children }) {\n  return (\n    ${html}\n      <body>{children}</body>\n    </html>\n  );\n}\n`;
  const next = (name: string, text: string) => project(name, { 'package.json': pkg({ next: '16', react: '19' }), 'tsconfig.json': '{}', 'app/layout.tsx': text });

  test('an attribute with an arrow function stays whole', () => {
    const tag = "<html lang=\"en\" className={fonts.map((f) => f.variable).join(' ')}";
    const dir = next('html-arrow', layout(`${tag}>`));
    init(dir);
    expect(read(dir, 'app/layout.tsx')).toContain(`    ${tag} suppressHydrationWarning mobile="">\n`);
    init(dir, ['--mode', 'dark', '--mobile', 'web']);
    expect(read(dir, 'app/layout.tsx')).toContain(`    ${tag} suppressHydrationWarning data-mode="dark">\n`);
  });

  test('a document on one line keeps its one <head>', () => {
    const dir = next('one-line', layout('<html><head><title>Shop</title></head>'));
    init(dir);
    expect(read(dir, 'app/layout.tsx').match(/<head>/g)).toHaveLength(1);
    expect(read(dir, 'app/layout.tsx')).toContain('__html: noFlashScript');
  });

  test('what counts only at the start of a module stays above the imports', () => {
    for (const [i, top] of [
      "/* Copyright (c) Example. */\n'use client';\n\n", '/// <reference types="next" />\n// @ts-nocheck\n', '/** @jsxImportSource react */\n\n',
    ].entries()) {
      const dir = next(`top-${i}`, layout('<html lang="en">', top));
      init(dir);
      expect(read(dir, 'app/layout.tsx')).toStartWith(`${top}${BASE}`);
    }
    // A comment about the first statement stays with it.
    for (const [i, about] of ['/** @type {import("./fonts").Fonts} */\n', '// @ts-expect-error It has no types.\n'].entries()) {
      const dir = next(`about-${i}`, layout('<html lang="en">', about));
      init(dir);
      expect(read(dir, 'app/layout.tsx')).toStartWith('import ');
      expect(read(dir, 'app/layout.tsx')).toContain(`\n${about}import { fonts }`);
    }
  });

  test('the imports go into the module that the page starts, not into a script beside it', () => {
    const old = '<!-- <script type="module" src="/src/index.css.ts"></script> -->';
    const dir = app('beside', {
      'index.html': HTML.replace('</head>', `  <script src="/config.js"></script>\n    ${old}\n  </head>`).replace('</body>', '<script type="module" src="/src/start.tsx"></script></body>'),
      'config.js': 'window.CONFIG = {};\n', 'src/index.css.ts': 'export {};\n', 'src/start.tsx': "import './index.css';\n",
    });
    init(dir);
    expect(read(dir, 'config.js')).toBe('window.CONFIG = {};\n');
    expect(read(dir, 'src/index.css.ts')).toBe('export {};\n');
    expect(read(dir, 'src/start.tsx')).toStartWith(BASE);
  });

  test('a page that writes no <head> is set up, too', () => {
    const dir = project('no-head', { 'index.html': '<!doctype html>\n<title>Shop</title>\n<header class="top">Shop</header>\n' });
    init(dir, ['--mode', 'dark']);
    const page = read(dir, 'index.html');
    expect(page).toMatch(/^<!doctype html>\n<html data-mode="dark" mobile>\n {4}<script data-prismora>[^\n]*<\/script>\n {4}<link [^\n]*core\.css">\n {4}<link [^\n]*prismora\.theme\.css">\n {4}<script [^\n]*standalone\.js"><\/script>\n<title>Shop/);
    expect(page).toEndWith('<title>Shop</title>\n<header class="top">Shop</header>\n');
  });

  test('each line keeps its end, also a very long one, and the file its byte order mark', () => {
    const long = '.a{color:red}'.repeat(10_000);
    const dir = project('ends', {
      'package.json': `\uFEFF${pkg({ '@angular/core': '21' })}`, 'tsconfig.json': '{}', 'src/index.html': HTML, 'src/main.ts': 'void 0;\n',
      'src/styles.css': `\uFEFF/* Ours */\r\n@import "./own.css";\r\nbody { margin: 0; }\r\n.late { color: red; }\n${long}`,
    });
    init(dir);
    runs(dir, ['add', 'landing', '--write']);
    const css = read(dir, 'src/styles.css');
    expect(css).toMatch(/^\uFEFF@import '@prismora\/elements\/css\/foundation-core\.css';\r\n(?:@import '[^']*';\r\n)+\/\* Ours \*\/\r\n@import "\.\/own\.css";\r\nbody \{ margin: 0; \}\r\n\.late \{ color: red; \}\n\.a\{/);
    expect(css).toEndWith(`}\n${long}`);
    expect(css).toContain('/css/components/site.css');
  });

  test('the servers of an MCP file stay as they are written', () => {
    const own = '"mine": { "command": "node", "args": ["server.js"] }\n\t}\n}\n';
    const dir = app('mcp-tabs', { '.mcp.json': `{\n\t"mcpServers": {\n\t\t${own}` });
    init(dir, ['--mcp', 'claude']);
    expect(read(dir, '.mcp.json')).toStartWith('{\n\t"mcpServers": {\n\t\t"prismora": {\n\t\t\t"command": "npx",');
    expect(read(dir, '.mcp.json')).toEndWith(`\n\t\t${own}`);
    expect(Object.keys(JSON.parse(read(dir, '.mcp.json')).mcpServers)).toEqual(['prismora', 'mine']);
  });
});

describe('the other files', () => {
  test('init stops at a prismora.json it cannot read', () => {
    for (const [name, text] of [['a comment', '{\n  // Our folder.\n  "css": "src/brand.css", "team": "shop"\n}\n'], ['a list', '[]\n']] as const) {
      const dir = app(`settings with ${name}`, { 'prismora.json': text });
      stops(dir, ['init', '--yes', '--no-install'], 'prismora.json is not');
      stops(dir, ['theme', 'build'], 'prismora.json is not');
    }
  });

  test('an MCP file that holds no object is left alone', () => {
    for (const [name, text] of [['comment', '{ "mcpServers": {} // ours\n}\n'], ['list', '[]\n'], ['null', 'null\n']] as const) {
      const dir = app(`mcp-${name}`, { '.mcp.json': text });
      expect(init(dir, ['--mcp', 'claude']).changes.some((c) => c.type === 'manual' && c.summary.includes('.mcp.json'))).toBe(true);
      expect(read(dir, '.mcp.json')).toBe(text);
    }
  });

  test('add --force replaces the page and its own files with a copy of each, and keeps what other pages use too', () => {
    const dir = app('add-force');
    init(dir);
    runs(dir, ['add', 'orders', '--write']);
    const files = ['src/pages/Orders.tsx', 'src/prismora/orders/data.ts', 'src/prismora/app-shell/data.ts'];
    const [page = '', data = '', shell = ''] = files;
    for (const file of files) write(dir, file, '// ours\n');
    // Another path helps when only the page is in the way, not when a file it imports is.
    expect(stops(dir, ['add', 'orders', '--write'], `${data} already exists`, `${page} already exists`, '--force').err).not.toContain('-o <file>');
    expect(stops(dir, ['add', 'button', '-o', page], `${page} already exists`, '-o <file>', '--force').err).not.toContain(data);
    runs(dir, ['add', 'orders', '--write', '--force']);
    expect(read(dir, page)).toContain('OrdersPage');
    expect(read(dir, data)).toContain('export const data');
    expect(read(dir, shell)).toBe('// ours\n');
    // The behaviour file was as generated: no copy of it.
    expect(Object.keys(tree(dir)).filter((file) => file.includes('.bak'))).toEqual([`${page}.bak`, `${data}.bak`]);
    for (const file of [page, data]) expect(read(dir, `${file}.bak`)).toBe('// ours\n');
    // The app shell's own command writes them new.
    runs(dir, ['add', 'app-shell', '--write']);
    expect(read(dir, shell)).toBe('// ours\n');
    runs(dir, ['add', 'app-shell', '--write', '--force']);
    expect(read(dir, shell)).toContain('export const workspaces');
    expect(read(dir, `${shell}.bak`)).toBe('// ours\n');
  });

  test('doctor names a theme path that holds something else', () => {
    const dir = app('doctor-own', { 'prismora.theme.ts': CONFIG });
    init(dir);
    write(dir, 'prismora.json', read(dir, 'prismora.json').replace('src/prismora.theme.css', 'src/index.css'));
    const checks = doctor(dir);
    const about = checks.filter((c) => c.message.includes('src/index.css'));
    expect(about).toHaveLength(1);
    expect(about[0]).toMatchObject({ level: 'warn', message: expect.stringContaining('"css" in prismora.json') });
  });
});
