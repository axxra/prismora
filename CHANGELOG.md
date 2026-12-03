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
