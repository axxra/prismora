/**
 * The test registry (tools/registry.ts): checked in and current, every file in an area, and the edges that decide
 * what a change runs again.
 */
import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative } from 'node:path';
import { closure, format, generate, listFiles, REGISTRY_FILE } from './registry';
import { report, usage } from './registry-usage';

const ROOT = join(import.meta.dir, '..');
const reg = generate();

describe('registry', () => {
  test('tools/registry.json is the registry the code makes (`bun run registry`)', () => {
    expect(readFileSync(join(ROOT, REGISTRY_FILE), 'utf8') === format(reg), 'tools/registry.json is out of date: run `bun run registry` and commit it').toBe(true);
  });

  test('the drift check fails on a stale registry and passes on the current one', () => {
    const dir = mkdtempSync(join(tmpdir(), 'registry-'));
    try {
      const stale = structuredClone(reg);
      delete stale.files['tools/registry.ts'];
      const file = join(dir, 'registry.json');
      writeFileSync(file, format(stale));
      const check = (path: string) => Bun.spawnSync([process.execPath, join(ROOT, 'tools/registry.ts'), '--check', `--file=${path}`], { cwd: ROOT, stderr: 'pipe' });
      const failed = check(file);
      expect(failed.exitCode).toBe(1);
      expect(failed.stderr.toString()).toContain('bun run registry');
      writeFileSync(file, format(reg));
      expect(check(file).exitCode).toBe(0);
    } finally { rmSync(dir, { recursive: true, force: true }); }
    // Two runs over the whole tree: 1.1 s each here, about 2.5 s each on a CI runner, so the 5 s default cut it off.
  }, 30_000);

  test('every file of the work tree is in it, in an area; one that no area takes fails', () => {
    expect(Object.keys(reg.files).sort()).toEqual(listFiles(ROOT));
    for (const [path, entry] of Object.entries(reg.files)) expect(reg.modules[entry.module]?.area, path).toBeTruthy();
    expect(() => generate(ROOT, [...listFiles(ROOT), 'nowhere/stray.txt'])).toThrow('No area for 1 file(s)');
  });

  test('new files count, ignored ones do not (git ls-files: tracked and untracked, not ignored)', () => {
    const dir = mkdtempSync(join(tmpdir(), 'registry-git-'));
    try {
      const git = (...args: string[]) => Bun.spawnSync(['git', ...args], { cwd: dir });
      git('init', '-q');
      writeFileSync(join(dir, '.gitignore'), 'ignored.ts\n');
      writeFileSync(join(dir, 'tracked.ts'), '');
      git('add', '.');
      writeFileSync(join(dir, 'untracked.ts'), '');
      writeFileSync(join(dir, 'ignored.ts'), '');
      expect(listFiles(dir)).toEqual(['.gitignore', 'tracked.ts', 'untracked.ts']);
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });

  test('hierarchy: an element is a module in its catalog area, with its stylesheet and styles module', () => {
    const input = reg.modules['pm-input'];
    expect(input?.area).toBe('forms');
    expect(input?.package).toBe('@prismora/elements');
    expect(input?.files).toContain('packages/elements/src/components/input.ts');
    expect(input?.files).toContain('packages/elements/css/src/components/input.css');
    expect(reg.files['packages/elements/src/components/input.ts']?.module).toBe('pm-input');
  });

  test('a fixture loads the standalone bundle, which is built from every element', () => {
    expect(reg.files['tests/fixtures/workflows.html']?.imports).toContain('artifact:standalone bundle');
    const { files } = closure(reg, 'workflows');
    for (const f of ['packages/elements/src/components/form-control.ts', 'packages/elements/src/components/kbd.ts', 'tests/fixtures/workflows.html', 'tools/build-elements.ts']) expect(files.has(f), f).toBe(true);
    // The site is not something this suite loads.
    expect(files.has('apps/site/src/routes/+layout.tsx')).toBe(false);
  });

  test('an element\'s group reaches its element, the site\'s chrome and its page, not the other elements', () => {
    const { files } = closure(reg, 'props:pm-kbd');
    expect(files.has('packages/elements/src/components/kbd.ts')).toBe(true);
    // The header and the settings drawer draw buttons and drawers on every page.
    expect(files.has('packages/elements/src/components/button.ts')).toBe(true);
    expect(files.has('apps/site/src/routes/components/[tag]/preview/+page.tsx')).toBe(true);
    expect(files.has('packages/elements/src/components/data-table.ts')).toBe(false);
    expect(files.has('apps/site/src/routes/generator/+page.tsx')).toBe(false);
  });

  test('a split suite has one group per element of the catalog and a unit for its lists', () => {
    expect(reg.units['props:pm-tabs']?.covers).toContain('pm-tabs');
    expect(reg.units['props:lists']?.after).toContain('props:pm-tabs');
    expect(reg.units['site-components:pm-tabs']?.kind).toBe('group');
    expect(reg.units['site-components:lists']).toBeUndefined();
  });

  test('steps read what their tools read: docs are not code, the unit tests read everything', () => {
    expect(closure(reg, 'typecheck').files.has('docs/RELEASING.md')).toBe(false);
    expect(closure(reg, 'unit').files.has('docs/RELEASING.md')).toBe(true);
    expect(closure(reg, 'lint').files.has('packages/elements/src/styles/input.ts')).toBe(false);
  });

  test('usedBy: which app of the repository uses which element, never another checkout (CI has none)', () => {
    expect(reg.usedBy['pm-alert']?.['template billing']).toContain('element');
    expect(Object.values(reg.usedBy).flatMap((by) => Object.keys(by))).not.toContain('fyrqo-site');
    // The site's demo catalog is not a use: no element is used by the site through its component pages alone.
    expect(Object.keys(reg.usedBy).filter((tag) => reg.usedBy[tag]?.site).length).toBeLessThan(Object.keys(reg.usedBy).length);
  });

  test('--usage reads another checkout by tag, class and import, flags old names, and skips one that is not here', () => {
    const dir = mkdtempSync(join(tmpdir(), 'consumer-'));
    try {
      mkdirSync(join(dir, 'src'));
      writeFileSync(join(dir, 'src/index.html'), '<pm-tabs></pm-tabs><span class="pm-badge">new</span>');
      writeFileSync(join(dir, 'src/app.css'), "@import '@prismora/css/foundation.css';");
      writeFileSync(join(dir, 'src/main.ts'), "import { Button } from '@prismora/elements/react';\nimport '@prismora/elements/rating';\nimport { ThemeController } from '@prismora/theme';");
      const repo = relative(join(ROOT, '..'), dir);
      const u = usage(ROOT, { config: { app: { dir: '', repo, why: 'a test' }, gone: { dir: '', repo: 'no-such-checkout-here', why: 'a test' } } });
      expect(u.usedBy['pm-tabs']?.app).toEqual(['element']);
      expect(u.usedBy['pm-badge']?.app).toEqual(['class']);
      expect(u.usedBy['pm-button']?.app).toEqual(['import']);
      expect(u.usedBy['pm-rating']?.app).toEqual(['import']);
      expect(u.consumers.app?.old.map((o) => o.specifier).sort()).toEqual(['@prismora/css/foundation.css', '@prismora/theme']);
      expect(u.absent.map((a) => a.name)).toEqual(['gone']);
      const text = report(u);
      expect(text).toContain('gone: not here');
      expect(text).toContain('Used by no real app');
    } finally { rmSync(dir, { recursive: true, force: true }); }
  });
});
