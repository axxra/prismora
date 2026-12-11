/**
 * The packages that moved into @prismora/elements in 0.7 (docs/rfcs/0001-one-package.md), with the import path that
 * replaces each of their entry points. One list for `prismora init` (which recognises an app set up before 0.7),
 * `prismora doctor` (which says what to change), and the last release of each old name, which only re-exports its
 * new path (tools/publish-moved.ts).
 */

/** The release that moved them: the version of the last release of each old name. */
export const MOVED_IN = '0.7.0';

/** Old package → its entry points: old subpath (`.`, `./core.css`, `./components/*`) → the import path to use now. */
export const MOVED: Readonly<Record<string, Readonly<Record<string, string>>>> = {
  '@prismora/css': {
    '.': '@prismora/elements/css',
    './core.css': '@prismora/elements/css/core.css',
    './foundation.css': '@prismora/elements/css/foundation.css',
    './theme.css': '@prismora/elements/css/theme.css',
    './typography.css': '@prismora/elements/css/typography.css',
    './utilities.css': '@prismora/elements/css/utilities.css',
    './components/*': '@prismora/elements/css/components/*',
    './src/*': '@prismora/elements/css/src/*',
  },
  '@prismora/tokens': { '.': '@prismora/elements/tokens' },
  '@prismora/color': { '.': '@prismora/elements/color' },
  '@prismora/motion': { '.': '@prismora/elements/motion' },
  '@prismora/theme': { '.': '@prismora/elements/theme', './browser': '@prismora/elements/theme/browser' },
  '@prismora/react': { '.': '@prismora/elements/react' },
  '@prismora/vue': { '.': '@prismora/elements/vue' },
  '@prismora/svelte': { '.': '@prismora/elements/svelte' },
  '@prismora/solid': { '.': '@prismora/elements/solid' },
  '@prismora/angular': { '.': '@prismora/elements/angular' },
};

/** The names of the packages that moved. */
export const MOVED_PACKAGES = Object.keys(MOVED);

/** The `npm deprecate` message of a moved package. */
export const movedMessage = (name: string) => `Moved into @prismora/elements: import from '${MOVED[name]?.['.'] ?? '@prismora/elements'}'`;

/** The import path that replaces an old one (`@prismora/css/components/app.css` → `@prismora/elements/css/components/app.css`), or undefined. */
export function movedImport(specifier: string): string | undefined {
  for (const [name, entries] of Object.entries(MOVED)) {
    if (specifier !== name && !specifier.startsWith(`${name}/`)) continue;
    const sub = specifier === name ? '.' : `.${specifier.slice(name.length)}`;
    if (entries[sub]) return entries[sub];
    for (const [pattern, target] of Object.entries(entries)) {
      if (!pattern.endsWith('/*') || !sub.startsWith(pattern.slice(0, -1))) continue;
      // Like package.json `exports`: one `*` in the target, which stands for what the pattern's `*` matched.
      const star = target.indexOf('*');
      const rest = sub.slice(pattern.length - 1);
      return star < 0 ? target : target.slice(0, star) + rest + target.slice(star + 1);
    }
  }
  return undefined;
}
