/**
 * Every YAML file the repository tracks parses: the workflows, Dependabot's settings, and the issue and discussion
 * forms. GitHub does not say when it cannot read a form: the template is simply not offered. A description with a
 * colon followed by a space, left unquoted, was such a file (the Show and tell form, until 0.9.0).
 */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import elements from '../packages/elements/package.json';
import fonts from '../packages/fonts/package.json';
import mcp from '../packages/mcp/package.json';

const root = join(import.meta.dir, '..');
const tracked = Bun.spawnSync(['git', 'ls-files', '*.yml', '*.yaml'], { cwd: root }).stdout.toString().split('\n').filter(Boolean);

test('the repository has YAML files to read', () => {
  expect(tracked.length).toBeGreaterThan(5);
  expect(tracked).toContain('.github/workflows/ci.yml');
});

for (const file of tracked) {
  test(`${file} parses`, () => {
    expect(() => Bun.YAML.parse(readFileSync(join(root, file), 'utf8'))).not.toThrow();
  });
}

test('Dependabot groups the packages of Bun by name, and what the published packages run on is a group of its own', () => {
  const text = readFileSync(join(root, '.github/dependabot.yml'), 'utf8');
  expect(text).not.toMatch(/^\s+dependency-type:/m);
  const runtime = (/^ {6}runtime:\n\s+patterns: \[(.+)\]$/m.exec(text)?.[1] ?? '').replaceAll("'", '').split(', ');
  const outside = [elements, fonts, mcp].flatMap(({ dependencies }) => Object.keys(dependencies)).filter((name) => !name.startsWith('@prismora/'));
  expect(outside).toContain('lit');
  expect(outside.filter((name) => !runtime.some((pattern) => new Bun.Glob(pattern).match(name)))).toEqual([]);
});

test('a launcher failure cannot interrupt a framework release or move the site on a retry', () => {
  const release = Bun.YAML.parse(readFileSync(join(root, '.github/workflows/release.yml'), 'utf8'));
  const normal = "github.event_name == 'push'";
  expect(release).toMatchObject({
    jobs: {
      publish: { if: normal, needs: 'assemble' },
      launcher: { needs: ['assemble', 'publish'], if: expect.stringContaining('workflow_dispatch') },
      announce: { if: normal, needs: 'publish' },
    },
  });
});
