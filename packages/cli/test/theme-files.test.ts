/** `prismora theme build --split`: a stylesheet for each named theme, what the project keeps of it, and what doctor says. */
import { describe, expect, test } from 'bun:test';
import { existsSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { cli, doctor, init, pkg, read, tree, workspace, write } from './workspace';

const { project } = workspace('theme-files');
const config = (themes: Record<string, object>) => `import { defineTheme } from '@prismora/elements/theme';\nexport default defineTheme(${JSON.stringify({ name: 'mine', seed: '#0f766e', themes })});\n`;
const THREE = { ocean: { seed: '#0277bd' }, 'Smith & Sons (dark)': { seed: '#7c4dff', scheme: 'dark' }, Ocean: { seed: '#2e7d32' } };
const css = (dir: string) => Object.keys(tree(dir)).filter((file) => file.endsWith('.css')).sort();
const ok = (dir: string, ...args: string[]) => { const r = cli(dir, args); expect(r.code, r.err).toBe(0); return r; };

describe('theme build --split', () => {
  test('writes the shared stylesheet and one for each named theme', () => {
    const dir = project('files', { 'prismora.theme.ts': config(THREE) });
    ok(dir, 'theme', 'build', '--split', '-o', 'css/app.css');
    expect(css(dir)).toEqual(['css/app.Ocean-2.css', 'css/app.Smith-Sons-dark.css', 'css/app.css', 'css/app.ocean.css']);
    expect(read(dir, 'css/app.css')).not.toMatch(/data-theme="ocean/i);
    expect(read(dir, 'css/app.ocean.css')).toContain('[data-theme="ocean"]');
    expect(read(dir, 'css/app.Ocean-2.css')).toContain('[data-theme="Ocean"]');
    expect(read(dir, 'css/app.Smith-Sons-dark.css')).toContain('color-scheme: dark');
    // Another file than the project's own changes no setting.
    expect(existsSync(join(dir, 'prismora.json'))).toBe(false);
  });

  test('is kept for the next build, for init and for doctor, until --no-split', () => {
    const dir = project('kept', { 'package.json': pkg({ react: '19' }), 'index.html': '<!doctype html><html><head></head><body></body></html>', 'src/main.tsx': '\n', 'prismora.theme.ts': config({ ocean: THREE.ocean, sand: { seed: '#b26a00' } }) });
    init(dir);
    const [shared, ocean, sand] = ['src/prismora.theme.css', 'src/prismora.theme.ocean.css', 'src/prismora.theme.sand.css'];
    expect(css(dir)).toEqual([shared]);
    const about = (file: string) => doctor(dir).filter((check) => check.message.startsWith(`${file} `)).map((check) => `${check.level}: ${check.message.slice(file.length + 1)}`);

    ok(dir, 'theme', 'build', '--split', '--dry-run');
    expect(css(dir)).toEqual([shared]);
    expect(read(dir, 'prismora.json')).not.toContain('split');
    ok(dir, 'theme', 'build', '--split');
    expect(css(dir)).toEqual([shared, ocean, sand].sort());
    expect(JSON.parse(read(dir, 'prismora.json')).split).toBe(true);
    for (const file of [shared, ocean, sand]) expect(about(file)).toEqual(['ok: is up to date']);

    const before = tree(dir);
    ok(dir, 'theme', 'build');
    expect(init(dir).changes.filter((c) => c.file?.endsWith('.css'))).toEqual([]);
    expect(tree(dir)).toEqual(before);

    rmSync(join(dir, ocean));
    write(dir, 'prismora.theme.ts', config({ ocean: { seed: '#014f86' } }));
    expect(about(ocean)[0]).toStartWith('fail: missing');
    expect(about(sand)[0]).toStartWith('warn: is of a theme that prismora.theme.ts does not write there any more');
    expect(ok(dir, 'theme', 'build').err).toContain(`Not written any more: ${sand}. Delete it when no page loads it.`);

    ok(dir, 'theme', 'build', '--no-split');
    expect(JSON.parse(read(dir, 'prismora.json')).split).toBe(false);
    expect(read(dir, shared)).toContain('[data-theme="ocean"]');
    expect(about(shared)).toEqual(['ok: is up to date']);
  });

  test('a stylesheet with something of yours in it stops the build before anything is written', () => {
    const dir = project('mine', { 'prismora.theme.ts': config({ ocean: THREE.ocean }), 'app.ocean.css': '.mine { color: red }\n' });
    const r = cli(dir, ['theme', 'build', '--split', '-o', 'app.css']);
    expect(r.code).toBe(1);
    expect(r.err).toContain('app.ocean.css already exists with other content');
    expect(css(dir)).toEqual(['app.ocean.css']);
  });

  test('needs a file to write to', () => {
    const dir = project('nowhere', { 'prismora.theme.ts': config({ ocean: THREE.ocean }) });
    expect(cli(dir, ['theme', 'build', '--split']).err).toContain('Name the first with -o <file>');
    expect(cli(dir, ['theme', 'build', '--split', '--no-split', '-o', 'a.css']).err).toContain('exclude each other');
  });
});
