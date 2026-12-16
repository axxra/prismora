import { describe, expect, test } from 'bun:test';
import json from '../../../apps/site/src/lib/versions.json';
import { compareVersions, versionLine } from '@prismora/elements/version';
import { isArchiveBuild, isVersionList, mergeLatest, versionList, type DocsVersion } from '../../../apps/site/src/lib/versions';

// Typed: the list may be empty (only the latest version offered), which JSON alone types as never[].
const data = json as { site: string; archived: DocsVersion[] };

const archived = [
  { line: '0.1', version: '0.1.3', url: 'https://v0-1.prismora.design' },
  { line: '0.2', version: '0.2.4', url: 'https://v0-2.prismora.design' },
];

describe('versions of the site', () => {
  test('the site of a version lists itself first, then only the earlier lines, newest first', () => {
    expect(versionList('0.3.0', archived, 'https://www.prismora.design')).toEqual({
      latest: '0.3.0',
      versions: [{ line: '0.3', version: '0.3.0', url: 'https://www.prismora.design' }, archived[1]!, archived[0]!],
    });
    // The line that is being released is never listed as an earlier one, and neither is a later one.
    expect(versionList('0.1.3', archived, 'https://www.prismora.design').versions.map((v) => v.line)).toEqual(['0.1']);
    expect(versionList('0.2.0', archived, 'https://www.prismora.design').versions.map((v) => v.line)).toEqual(['0.2', '0.1']);
  });
  test('lines compare as numbers, not as text', () => {
    expect(versionLine('0.10.2')).toBe('0.10');
    expect(compareVersions('0.10', '0.9')).toBeGreaterThan(0);
    expect(compareVersions('1.0', '0.12')).toBeGreaterThan(0);
    expect(compareVersions('0.2', '0.2')).toBe(0);
  });
  test('a frozen copy takes the newer versions from the latest site and keeps its own address', () => {
    const own = versionList('0.1.3', [], 'https://www.prismora.design');
    const latest = versionList('0.3.0', archived, 'https://www.prismora.design');
    const merged = mergeLatest(own, latest, 'https://v0-1.example.pages.dev');
    expect(merged.latest).toBe('0.3.0');
    expect(merged.versions.map((v) => `${v.line} ${v.url}`)).toEqual(['0.3 https://www.prismora.design', '0.2 https://v0-2.prismora.design', '0.1 https://v0-1.example.pages.dev']);
    // A copy the latest site does not list yet is still in its own menu.
    expect(mergeLatest(versionList('0.2.4', [], 'x'), versionList('0.3.0', [archived[0]!], 'https://www.prismora.design'), 'https://here.example').versions.map((v) => v.line)).toEqual(['0.3', '0.2', '0.1']);
  });
  test('an answer that is not a list of versions is refused', () => {
    expect(isVersionList(versionList('0.3.0', archived, 'https://www.prismora.design'))).toBe(true);
    for (const bad of [null, {}, { latest: '0.3.0' }, { latest: '0.3.0', versions: [{ line: '0.2', version: '0.2.4', url: 'javascript:alert(1)' }] }, { latest: '0.3.0', versions: [{ line: 'x', version: '0.2.4', url: 'https://a.example' }] }, { latest: 3, versions: [] }]) {
      expect(isVersionList(bad)).toBe(false);
    }
  });
  test('a build from a release-line branch is a frozen copy; main and feature branches are not', () => {
    expect(isArchiveBuild({ CF_PAGES_BRANCH: 'v0.1' })).toBe(true);
    expect(isArchiveBuild({ CF_PAGES_BRANCH: 'v1.12' })).toBe(true);
    expect(isArchiveBuild({ CF_PAGES_BRANCH: 'main' })).toBe(false);
    expect(isArchiveBuild({ CF_PAGES_BRANCH: 'v0.1-fix' })).toBe(false);
    expect(isArchiveBuild({})).toBe(false);
    expect(isArchiveBuild({ PRISMORA_DOCS_ARCHIVE: '1' })).toBe(true);
  });
  test('the committed list: unique lines, the last release of each, an https address made from the line', () => {
    const lines = data.archived.map((v) => v.line);
    expect(new Set(lines).size).toBe(lines.length);
    for (const v of data.archived) {
      expect(versionLine(v.version)).toBe(v.line);
      expect(v.url).toBe(`https://v${v.line.replaceAll('.', '-')}.prismora.design`);
    }
    expect(isVersionList(versionList('99.0.0'))).toBe(true);
  });
});
