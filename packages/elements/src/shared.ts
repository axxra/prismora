/**
 * State that must exist once per page, not once per copy of this package. Two bundles (a micro-frontend, a CDN
 * script next to an npm build) or two versions of `@prismora/elements` each get their own module scope, so plain
 * module-level maps would split: icons registered through one copy would never reach the `<pm-icon>` that the
 * other copy registered. The store hangs off `globalThis` under a registered symbol, which every copy finds.
 */
const store = ((globalThis as unknown as Record<symbol, Record<string, unknown>>)[Symbol.for('prismora')] ??= {});

/** The page-wide value for `key`, created by `init` the first time any copy asks for it. Its type is what every copy agrees on: one that changes needs a new key. */
export const shared = <T>(key: string, init: () => T): T => (store[key] ??= init()) as T;
