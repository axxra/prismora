import { expect, test } from 'bun:test';
import { releases, withoutComments } from '../../../apps/site/src/lib/server/changelog';
import { isDocs, undocumented, unreleased } from '../../../tools/feature-docs';

const changelog = (unreleasedBody: string) => `# Changelog\n\n## Unreleased\n\n${unreleasedBody}\n\n## 0.5.0 (2026-12-09)\n\n### Cards\n- Released.\n`;
const BASE = changelog('### Fixes\n- An old fix.');

test('the lines of "Unreleased", with their wrapped text and their heading', () => {
  expect(unreleased(changelog('### Features\n- **Icons.** One\n  and two.\n\n### Fixes\n- A fix.'))).toEqual([
    { heading: 'Features', text: '**Icons.** One and two.' },
    { heading: 'Fixes', text: 'A fix.' },
  ]);
  expect(unreleased('## 0.5.0\n- Released.')).toEqual([]);
});

test('a new line outside Fixes needs a docs change, or says why it needs none', () => {
  const feature = changelog('### Features\n- A new option.\n\n### Fixes\n- An old fix.');
  expect(undocumented(BASE, feature, ['CHANGELOG.md', 'packages/cli/src/cli.ts'])).toEqual(['"A new option." (under "Features"): no docs change']);
  for (const docs of ['apps/site/src/routes/docs/ai/+page.tsx', 'packages/cli/README.md', 'README.md', 'packages/elements/components.json']) {
    expect(undocumented(BASE, feature, ['CHANGELOG.md', docs])).toEqual([]);
  }
  const reasoned = changelog('### Frameworks\n- The examples run Fyrqo 0.8.\n  <!-- docs: none, only the examples change -->');
  expect(undocumented(BASE, reasoned, ['CHANGELOG.md'])).toEqual([]);
  // A reason is needed: the bare marker does not count.
  expect(undocumented(BASE, changelog('### Site\n- A change. <!-- docs: none -->'), ['CHANGELOG.md'])).toHaveLength(1);
});

test('fixes, dependencies, lines already there and a release need nothing', () => {
  expect(undocumented(BASE, changelog('### Fixes\n- An old fix.\n- A new fix.\n\n### Dependencies\n- Lit 3.4.'), ['CHANGELOG.md'])).toEqual([]);
  const feature = changelog('### Features\n- A new option.');
  expect(undocumented(feature, feature, ['CHANGELOG.md', 'packages/elements/css/src/base.css'])).toEqual([]);
  // The release commit: "Unreleased" becomes the version's section and starts again empty.
  expect(undocumented(feature, '# Changelog\n\n## Unreleased\n\n## 0.6.0 (2026-12-12)\n\n### Features\n- A new option.\n', ['CHANGELOG.md'])).toEqual([]);
});

test('a Migration note needs the upgrade guide, even under Fixes', () => {
  const migration = changelog('### Fixes\n- Renamed `--pm-x`.\n  **Migration:** set `--pm-y`.');
  expect(undocumented(BASE, migration, ['CHANGELOG.md', 'README.md'])).toEqual(['"Renamed `--pm-x`. **Migration:** set `--pm-y`.": has a Migration note, and the upgrade guide (apps/site/src/routes/docs/upgrading/) is unchanged']);
  expect(undocumented(BASE, migration, ['CHANGELOG.md', 'apps/site/src/routes/docs/upgrading/+page.tsx'])).toEqual([]);
});

test('what counts as the docs', () => {
  expect(['apps/site/src/routes/docs/tokens/+page.tsx', 'apps/site/src/lib/llms.ts', 'packages/icons/README.md', 'packages/elements/src/catalog.ts'].every(isDocs)).toBe(true);
  expect(['CHANGELOG.md', 'AGENTS.md', 'apps/site/src/lib/generator/model.ts', 'packages/elements/src/components/button.ts', 'examples/html/README.md'].some(isDocs)).toBe(false);
});

test('the reason stays out of the changelog page', () => {
  const [release] = releases(changelog('### Site\n- A change.\n  <!-- docs: none, only the site changes -->\n  Still the same line. <!-- one more -->'));
  expect(release!.html).toContain('<li>A change. Still the same line.</li>');
  expect(release!.html).not.toContain('docs: none');
  expect(release!.html).not.toContain('&lt;!--');
});

test('changelog comments are dropped whole, and nothing that starts one is left', () => {
  expect(withoutComments('- A thing. <!-- docs: none, internal -->\n- B\n')).toBe('- A thing. \n- B\n');
  expect(withoutComments('a\n  <!-- a note -->\nb\n')).toBe('a\nb\n');
  expect(withoutComments('x <!-- one --> y <!-- two --> z')).toBe('x  y  z');
  // Removing the inner comment joins `<!` and `--` into a new opener, which goes too.
  expect(withoutComments('<!<!---->-- z')).toBe('')
  expect(withoutComments('keep <!-- never closed')).toBe('keep ');
  expect(withoutComments('<!--<!-- -->-->x').includes('<!--')).toBe(false);
})
