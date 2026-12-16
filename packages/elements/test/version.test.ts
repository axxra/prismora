import { expect, test } from 'bun:test';
import { compareVersions, versionLine } from '../src/version';

test('versions are ordered by semver precedence, pre-releases before their release', () => {
  // The example of https://semver.org/#spec-item-11, shuffled.
  const ordered = ['1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0', '1.0.1', '1.1.0', '2.0.0'];
  const shuffled = [...ordered].reverse().sort((a, b) => (a.length % 3) - (b.length % 3));
  expect(shuffled.sort(compareVersions)).toEqual(ordered);
  for (let i = 1; i < ordered.length; i++) {
    expect(compareVersions(ordered[i] ?? '', ordered[i - 1] ?? '')).toBe(1);
    expect(compareVersions(ordered[i - 1] ?? '', ordered[i] ?? '')).toBe(-1);
  }
});

test('numbers compare as numbers; a tag\'s v and build metadata do not count; lines compare too', () => {
  expect(compareVersions('0.10.0', '0.9.9')).toBe(1);
  expect(compareVersions('v0.9.0', '0.9.0')).toBe(0);
  expect(compareVersions('1.0.0+build.5', '1.0.0')).toBe(0);
  expect(compareVersions('0.10', '0.9')).toBe(1);
  expect(compareVersions('0.2', '0.2.0')).toBe(0);
  expect(compareVersions('1.0.0-rc.1+build.5+x', '1.0.0-rc.1')).toBe(0);
});

test('the release line of a version', () => {
  expect(versionLine('0.2.1')).toBe('0.2');
  expect(versionLine('v0.10.0-rc.1')).toBe('0.10');
});
