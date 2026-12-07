/**
 * The versions this site can show. The latest version is this site; each earlier release line (0.1, 0.2, …) is a
 * frozen copy of the site at the last release of that line, built from the branch `v<line>` and served at its own
 * address. `versions.json` lists those copies; `tools/version.ts --keep-docs` adds a line to it, only for a version
 * that people use (none today).
 *
 * A frozen copy cannot know what was released after it, so it asks the latest site (`/versions.json`).
 */
import data from './versions.json';

export interface DocsVersion { line: string; version: string; url: string }
export interface VersionList { latest: string; versions: DocsVersion[] }

/** Where the latest version lives. */
export const LATEST_SITE: string = data.site;
/** "0.2" for "0.2.1". */
export const lineOf = (version: string) => version.split('.').slice(0, 2).join('.');
/** Above zero when line `a` is newer than line `b`. */
export function compareLines(a: string, b: string): number {
  const [a1 = 0, a2 = 0] = a.split('.').map(Number);
  const [b1 = 0, b2 = 0] = b.split('.').map(Number);
  return a1 - b1 || a2 - b2;
}

/** What the site of `current` knows by itself: its own line, then the earlier lines, newest first. */
export function versionList(current: string, archived: DocsVersion[] = data.archived, site: string = data.site): VersionList {
  const line = lineOf(current);
  const earlier = archived.filter((v) => compareLines(line, v.line) > 0).sort((a, b) => compareLines(b.line, a.line));
  return { latest: current, versions: [{ line, version: current, url: site }, ...earlier] };
}

/**
 * The list a frozen copy shows once the latest site has answered. The copy stays in it under its own address even
 * when the latest site does not list it.
 */
export function mergeLatest(own: VersionList, latest: VersionList, ownUrl: string): VersionList {
  const self = { ...own.versions[0]!, url: ownUrl };
  const others = latest.versions.filter((v) => v.line !== self.line);
  return { latest: latest.latest, versions: [...others, self].sort((a, b) => compareLines(b.line, a.line)) };
}

/** Whether an answer of `/versions.json` has the shape this code reads. */
export function isVersionList(value: unknown): value is VersionList {
  const list = value as VersionList | null;
  const text = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length < 200;
  return !!list && text(list.latest) && Array.isArray(list.versions) && list.versions.length < 100
    && list.versions.every((v) => v && /^\d+\.\d+$/.test(v.line) && text(v.version) && /^https:\/\/[a-z0-9.-]+$/.test(v.url));
}

/** A build from a release-line branch (`v0.1` on the host) is a frozen copy. */
export const isArchiveBuild = (env: Record<string, string | undefined>) => /^v\d+\.\d+$/.test(env.CF_PAGES_BRANCH ?? '') || env.PRISMORA_DOCS_ARCHIVE === '1';
