/**
 * Every YAML file the repository tracks parses: the workflows, Dependabot's settings, and the issue and discussion
 * forms. GitHub does not say when it cannot read a form: the template is simply not offered. A description with a
 * colon followed by a space, left unquoted, was such a file (the Show and tell form, until 0.9.0).
 */
import { expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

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
