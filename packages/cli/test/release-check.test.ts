/** The checks the release workflow runs before publishing (tools/release-check.ts). */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { expect, test } from 'bun:test';
import { releases } from '../../../apps/site/src/lib/server/changelog';
import { archiveOutgoing, archiveProblems, changelogSection, releaseProblems } from '../../../tools/release-check';

const changelog = '# Changelog\n\n## Unreleased (0.3.0)\n- Next\n\n## 0.2.0 (2026-12-10)\n\n### Added\n- Templates\n\n## 0.1.3 (2026-12-03)\n- Older\n';

test('the notes of a release are its section of the changelog', () => {
  expect(changelogSection(changelog, '0.2.0')).toBe('### Added\n- Templates');
  expect(changelogSection(changelog, '0.1.3')).toBe('- Older');
  expect(changelogSection(changelog, '0.3.0')).toBeUndefined();
});

test('a release stops when a package has another version or the changelog has no section', () => {
  const ok = [{ name: '@prismora/elements', version: '0.2.0' }, { name: '@prismora/cli', version: '0.2.0' }];
  expect(releaseProblems('v0.2.0', ok, changelog)).toEqual([]);
  expect(releaseProblems('v0.2.0', [ok[0]!, { name: '@prismora/cli', version: '0.1.3' }], changelog)).toEqual(['@prismora/cli is 0.1.3, the tag says 0.2.0 (run bun tools/version.ts 0.2.0)']);
  expect(releaseProblems('v0.3.0', [{ name: '@prismora/elements', version: '0.3.0' }], changelog)[0]).toContain('CHANGELOG.md has no "## 0.3.0 (date)" section');
});

test('a release that starts a new line makes the outgoing line an earlier version of the site', () => {
  const site = 'https://www.prismora.design';
  const v01 = { line: '0.1', version: '0.1.3', url: 'https://v0-1.prismora.design' };
  // A patch of the same line changes nothing.
  expect(archiveOutgoing([], '0.1.2', '0.1.3', site)).toEqual([]);
  expect(archiveOutgoing([], '0.1.3', '0.2.0', site)).toEqual([v01]);
  // Already listed (written by hand, or the tool run twice): one entry, with the last release of the line.
  expect(archiveOutgoing([{ ...v01, version: '0.1.2' }], '0.1.3', '0.2.0', site)).toEqual([v01]);
  expect(archiveOutgoing([v01], '0.2.4', '1.0.0', site)).toEqual([{ line: '0.2', version: '0.2.4', url: 'https://v0-2.prismora.design' }, v01]);
  // Going back (a patch of an older line) is not a new line.
  expect(archiveOutgoing([v01], '0.2.0', '0.1.4', site)).toEqual([v01]);
});

test('a release stops when its own line is listed as an earlier version', () => {
  const v01 = { line: '0.1', version: '0.1.3', url: 'https://v0-1.prismora.design' };
  expect(archiveProblems('v0.2.0', [v01])).toEqual([]);
  expect(archiveProblems('v0.1.4', [v01])).toEqual(['apps/site/src/lib/versions.json lists 0.1 as an earlier version, but the release is v0.1.4']);
});

/* ---- The changelog page of the site is built from the same file (apps/site/src/lib/server/changelog.ts) ---- */

test('the changelog renders: sections, lists with wrapped lines, code, bold, links, and nothing unescaped', () => {
  const out = releases('# Changelog\n\nIntro.\n\n## Unreleased (0.3.0)\n\n### Added\n- `pm-x` with **bold** and a\n  wrapped line, see [docs](https://www.prismora.design/docs/x) and [file](ROADMAP.md).\n- <script>alert(1)</script>\n\nA paragraph.\n\n## 0.2.0 (2026-12-10)\n- One\n');
  expect(out.map((r) => [r.id, r.title])).toEqual([['vunreleased-0-3-0', 'Unreleased (0.3.0)'], ['v0-2-0-2026-12-10', '0.2.0 (2026-12-10)']]);
  expect(out[0]!.html).toBe([
    '<h3 id="vunreleased-0-3-0-added">Added</h3>',
    '<ul>',
    '<li><code>pm-x</code> with <strong>bold</strong> and a wrapped line, see <a href="/docs/x">docs</a> and <a href="https://github.com/axxra/prismora/blob/main/ROADMAP.md">file</a>.</li>',
    '<li>&lt;script&gt;alert(1)&lt;/script&gt;</li>',
    '</ul>',
    '<p>A paragraph.</p>',
  ].join('\n'));
  expect(out[1]!.html).toBe('<ul>\n<li>One</li>\n</ul>');
  // Each release lists its areas, for the docs menu and the on-this-page list.
  expect(out[0]!.sections).toEqual([{ id: 'vunreleased-0-3-0-added', text: 'Added' }]);
  expect(out[1]!.sections).toEqual([]);
});

test('the real CHANGELOG.md renders without leftover Markdown', () => {
  const out = releases(readFileSync(join(import.meta.dir, '../../../CHANGELOG.md'), 'utf8'));
  expect(out.length).toBeGreaterThan(3);
  for (const release of out) {
    expect(release.html.length, release.title).toBeGreaterThan(20);
    const text = release.html.replace(/<code>[^<]*<\/code>/g, '');
    expect(text.match(/\*\*|\]\(|^#{2,4} /m)?.[0], release.title).toBeUndefined();
    expect((release.html.match(/<ul>/g) ?? []).length, release.title).toBe((release.html.match(/<\/ul>/g) ?? []).length);
  }
});
