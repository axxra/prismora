# Changelog

All notable changes to Prismora. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and
the 15 `@prismora/*` packages are released together under one version ([how versions work](https://prismora.design/docs/versioning)).

## Unreleased (0.2.0)

### CLI

#### Fixed
- `prismora init` run a second time no longer resets the theme CSS to the default theme. The CSS is rebuilt from
  your own theme config, and the CSS path, framework and phone layout recorded in `prismora.json` are kept.
- Node 20 to 22.12: `init` now writes `prismora.theme.mjs` (these versions cannot read a `.ts` config), so
  `theme build` and `doctor` work after it.
- A mistyped flag prints one line (`Unknown option '--sede'`) instead of a stack trace.
- `--json` output is no longer mixed with the package manager's output (that goes to stderr).
- Files with Windows line endings are patched correctly and keep their line endings. Before, an Astro layout could
  get a second frontmatter block and a Qwik root was left half set up.
- `doctor` reports a theme config it cannot load as a failed check instead of stopping.
- `add --write` writes a Qwik route (`src/routes/<name>/index.tsx`) instead of printing the page, and writes `.jsx`
  pages without TypeScript syntax in JavaScript projects.
- The package manager is found in workspaces (a lockfile in a parent folder) and when the CLI is started with
  `pnpm dlx`, `yarn dlx` or `bunx` in a project that has no lockfile yet.
- A `package.json` that is not valid JSON is reported by name.

#### Changed
- Without a terminal, `init` needs `--yes` to write files. Without it (also with `--json` alone) it prints the
  plan and exits with code 1. **Migration:** scripts and agents that ran `init --json` must add `--yes`.
- At a workspace root, `init` stops and names the app folders to run it in. Pass `--framework` to set it up there anyway.
- `add -o <file>` and `add --write` do not replace an existing file. Pass `--force` to replace it.
- `prismora.json` has a `version` field and records the font, colour mode and phone layout chosen at init.

#### Added
- `prismora update`: moves every `@prismora/*` package in the project to one version and rebuilds the theme CSS.
- `prismora doctor` also checks that the packages are on one version, that there are no duplicate copies, that the
  styles, elements and no-flash script are wired into the app, and that the theme CSS matches its config. It tells
  you when a newer release exists (`--offline` skips that).
- `--version`, `--cwd <dir>`, `--force` and help per command (`prismora init --help`).

### Icons

#### Added
- **Over 1,100 icons** (was 119) in 23 categories: navigation, arrows, actions, status, files, communication, people,
  security, commerce and finance, charts and data, time, media, devices, development, text editing, layout, travel
  and maps, home, health, education, weather, food and objects. Drawn by [Lucide](https://lucide.dev) (ISC).
- `@prismora/icons/brands`: 136 brand marks (GitHub, GitLab, Google, Stripe, Visa, PayPal, Discord, React, Vue…)
  from Simple Icons (CC0). They register and render like any other icon.
- `@prismora/icons/meta`: `ICON_GROUPS`, `ICON_WORDS` (search words: "delete" finds `trash`) and `BRAND_ICONS`, for
  icon pickers. `iconExportName('chevron-down')` gives the export name.
- The icons page has categories, search by meaning, and a brands tab.

#### Changed
- Every icon is now the Lucide drawing of the same name, so the 119 existing icons look slightly different. All
  names and exports are unchanged. `import` and `package` are exported as `importIcon` and `packageIcon`.
- Licences are stated: Lucide's licence text ships in the icons package and `NOTICE.md` lists third-party work.

### Site
- Header: the Icons link is gone (it is in the docs menu, search and footer), and GitHub is an icon button.

### Packages

#### Fixed
- `@prismora/angular` is now compiled with Angular 20 and its peer range is `>=20`. It was compiled with Angular 22
  while claiming `>=17`, and an Angular app cannot link a library compiled with a newer Angular than its own.
  **Migration:** Angular 17 to 19 apps use the elements directly (`@prismora/elements` with
  `CUSTOM_ELEMENTS_SCHEMA`); the package only adds forms integration.
- Two copies of `@prismora/elements` on one page (two bundles, a CDN script next to an npm build, or two versions)
  now share the icon registry, element ids, phone mode and open toasts. Before, icons registered through one copy
  did not show in elements registered by the other, and ids could repeat. Two different versions log one warning.
- Read-only `pm-checkbox` and `pm-switch` no longer toggle (they did, despite the `readonly` attribute), and set
  `aria-readonly`.
- Styles that read tokens which do not exist now read the real ones, so they follow the theme: easing
  (`--pm-ease-decelerate`), shadows (`--pm-elevation-*`), `--pm-font-weight-regular`, `--pm-color-bg-raised`. Visible
  changes: the tour card and the selected scheduler view button have their shadow, and filter inputs in a data-table
  header are regular weight.
- `custom-elements.json` lists modules in a stable order.

#### Added
- `--pm-space-2-5` (0.625rem) is a real spacing token; thirteen components already used that step through a fallback.
- `VERSION` export in `@prismora/elements` (also `@prismora/elements/version`), `theme`, `color`, `tokens`, `motion`,
  `icons` and `mcp/tools`.
- `deprecated(what, since, use)` in `@prismora/elements`: the warn-once helper behind every deprecation.
- `@prismora/theme/browser` has type declarations; `@prismora/mcp` declares Node 20+.

#### Changed
- `@prismora/elements` no longer depends on `@prismora/motion` (it never imported it), and marks fewer files as having
  side effects, so bundlers drop more unused code.
- `define()` from `@prismora/elements` is marked deprecated (it has done nothing since elements began registering on
  import). Use `import '@prismora/elements/define'`.

### Project
- A public API contract test (`packages/elements/test/contract.test.ts`): element tags, attributes, events, slots and
  parts, package exports and every `--pm-*` token are snapshotted, and a token that is read but never defined fails.
- `bun run pack` now imports every packed entry in Node without a DOM (what a server-rendered app does at start-up) and
  type-checks the packed declarations with `skipLibCheck` off.
- Behaviour tests for dialog, tooltip, checkbox, switch, card, button group, skeleton and spinner.
- `ROADMAP.md` replaces the old plan document; build output of the example apps is no longer committed.

## 0.1.3 (2026-12-03)

Found by testing 17 fresh framework apps (`tools/test-apps.ts`).

### Added
- `init` supports Next.js Pages Router, React Router 7, TanStack Start, Preact, SolidStart, Qwik and Lit, and installs `@prismora/cli`.
- Generated pages register the icons they use.

### Fixed
- Solid 2 typings; events are written `onPm-*` (Solid 2 removed `on:`).
- Fonts are exported as `@prismora/fonts/pairing-*.css`.

## 0.1.2 (2026-12-03)

### Fixed
- MIT licence field on the framework wrapper packages.

## 0.1.1 (2026-12-03)

- First release through GitHub Actions with npm trusted publishing and provenance. No code changes.

## 0.1.0 (2026-12-03)

- First release: theme generator, five surfaces, motion, CSS, web components, framework wrappers, icons, fonts, CLI and MCP server.
