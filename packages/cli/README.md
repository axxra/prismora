# @prismora/cli

Prismora CLI: set up any framework, build and export themes, add components and templates, check and update your setup.

```sh
npx @prismora/cli init                    # interactive: framework, colour, surface, fonts
npx @prismora/cli add dashboard --write   # a page template (or a component) in your framework
npx @prismora/cli list                    # every component and template
npx @prismora/cli theme build             # prismora.theme.ts → prismora.theme.css
npx @prismora/cli doctor                  # versions, duplicate copies, wiring, theme, contrast
npx @prismora/cli doctor --imports --json # optional registration audit with package and TS aliases
npx @prismora/cli update                  # move every @prismora/* package to one version, rebuild the theme CSS
```

- `init` can be run again at any time: it keeps your theme config and the settings recorded in `prismora.json`.
- Every command takes `--json` (for scripts and coding agents), `--cwd <dir>` and `--help`. Where there is no terminal
  to confirm on, `init` needs `--yes` to write files; without it it prints the plan and exits with code 1.
- `add` never replaces an existing file unless you pass `--force`.
- Runs on Node 20+ and Bun. On Node older than 22.13 the theme config is written as `prismora.theme.mjs`.

Documentation: [www.prismora.design/docs](https://www.prismora.design/docs) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
