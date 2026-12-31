# @prismora/cli

Prismora CLI: set up any framework, build and export themes, add components and templates, check and update your setup.

The `create-prismora` launcher forwards options to `@prismora/cli/bin/prismora.js` with `init` selected. This file executes the command immediately. In scripts, use `npx @prismora/cli init --dry-run --json` to preview changes without writing files.

New bundled starters load `@prismora/elements/css/foundation-core.css`, the optional font pairing and the complete CSS from `prismora theme build`. Plain HTML loads `core.css` for all component classes. Running `init` again preserves existing stylesheet imports. In an app that loads the base styles already, the theme and its fonts go right below them.

```sh
npx @prismora/cli init                    # interactive: framework, colour, surface, fonts
npx @prismora/cli add dashboard --write   # a page template (or a component) in your framework
npx @prismora/cli list                    # every component and template
npx @prismora/cli theme build             # prismora.theme.ts → prismora.theme.css
npx @prismora/cli theme build --split     # and a stylesheet of its own for each named theme
npx @prismora/cli theme export --format figma -o figma   # the theme as Figma variables, a file per mode
npx @prismora/cli doctor                  # versions, duplicate copies, wiring, style sheets, theme, contrast
npx @prismora/cli doctor --imports --json # optional registration audit with package and TS aliases
npx @prismora/cli update                  # move every @prismora/* package to one version, rebuild the theme CSS
```

- `init` can be run again at any time. It keeps your theme config and the settings recorded in `prismora.json`, and changes the lines it wrote itself when you give another answer.
- Every command takes `--json` (for scripts and coding agents), `--cwd <dir>` and `--help`. Where there is no terminal
  to confirm on, `init` needs `--yes` to write files; without it it prints the plan and exits with code 1.
- In a standalone HTML project created by `init`, `add dashboard --write` reuses the entry's styles and script. The page includes its own icons and uses JavaScript modules for its data and behavior. Preview it over HTTP from the project root with the packages installed.
- `doctor` checks that the packages are installed and names every step of the setup that is not done, also those that `init` left to you.
- Code from `add` imports the style sheets of its `pm-…` classes. In Angular, `--write` adds them to your global stylesheet. `doctor` names a class that no loaded style sheet has, and the import to add.
- `doctor --imports` traces registrations by page through layouts, local modules, package aliases and TypeScript paths. It skips symbolic links. With `--json`, inspect `imports.byRoute` for each tag’s creating file, line, owners and confidence. Check `reasons` and `blockedBy` in `imports.findings` before moving an import. Test each page directly so an earlier visit cannot hide a missing registration.
- No command replaces a file of yours: a stylesheet, a theme config, a page, or generated CSS with your own rules in it.
  The command names the file, writes nothing and exits with code 1. Pass another path, or `--force` to replace the file
  and keep a copy next to it (`theme.css.bak`).
- Runs on Node 20+ and Bun. On Node older than 22.13 the theme config is written as `prismora.theme.mjs`.

Documentation: [www.prismora.design/docs](https://www.prismora.design/docs) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
