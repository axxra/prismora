/** Version of this package (set by tools/version.ts; every @prismora package is released under the same one). */
export const VERSION = '0.19.0';

/** Prismora's docs site and its repository: the packages, the CLI, the MCP server and the site link to these. */
export const SITE_URL = 'https://www.prismora.design';
export const REPO_URL = 'https://github.com/axxra/prismora';

/** A version's parts: the three numbers and the pre-release identifiers (`1.0.0-rc.1` → [1, 0, 0], ['rc', '1']). */
function parts(version: string): { core: number[]; pre: string[] } {
  // A leading `v` (a tag) and build metadata (`+…`) do not take part in the order.
  // indexOf, not /\+.*$/: that pattern is quadratic on a string of many '+' (code scanning, js/polynomial-redos).
  const trimmed = version.trim().replace(/^v/, '');
  const plus = trimmed.indexOf('+');
  const v = plus < 0 ? trimmed : trimmed.slice(0, plus);
  const dash = v.indexOf('-');
  return { core: (dash < 0 ? v : v.slice(0, dash)).split('.').map((n) => Number(n) || 0), pre: dash < 0 ? [] : v.slice(dash + 1).split('.') };
}

/**
 * Compare two versions by semver precedence (https://semver.org/#spec-item-11): below zero when `a` is older, zero
 * when they are the same, above zero when `a` is newer. A pre-release comes before its release
 * (`1.0.0-alpha` < `1.0.0-alpha.1` < `1.0.0-beta` < `1.0.0-rc.1` < `1.0.0`); a leading `v` and build metadata are
 * ignored, and a missing part counts as 0, so release lines compare too (`0.2` < `0.10`).
 */
export function compareVersions(a: string, b: string): number {
  const x = parts(a);
  const y = parts(b);
  for (let i = 0; i < 3; i++) {
    const d = (x.core[i] ?? 0) - (y.core[i] ?? 0);
    if (d) return Math.sign(d);
  }
  // The release is newer than any of its pre-releases.
  if (!x.pre.length || !y.pre.length) return Math.sign(y.pre.length - x.pre.length);
  for (let i = 0; i < Math.max(x.pre.length, y.pre.length); i++) {
    const p = x.pre[i];
    const q = y.pre[i];
    // A longer list of identifiers is newer when all before are equal.
    if (p === undefined) return -1;
    if (q === undefined) return 1;
    if (p === q) continue;
    const pn = /^\d+$/.test(p);
    const qn = /^\d+$/.test(q);
    // Numbers compare as numbers and come before words; words compare in ASCII order.
    if (pn && qn) return Math.sign(Number(p) - Number(q));
    if (pn !== qn) return pn ? -1 : 1;
    return p < q ? -1 : 1;
  }
  return 0;
}

/** The release line of a version: "0.2" for "0.2.1" (and for "v0.2.1"). */
export const versionLine = (version: string): string => version.trim().replace(/^v/, '').split('.').slice(0, 2).join('.');
