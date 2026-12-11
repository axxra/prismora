# Prismora × Astro

A reference app showing a complete Prismora setup in Astro. The files are what
`npx @prismora/cli init` writes for this framework; the page uses typed components with two-way binding, a toast, a
light/dark toggle that remembers the choice, and native phone patterns.

## Run it

```sh
bun install          # from the repository root
cd examples/astro
bun run dev
```

`bun run build` writes the production build to `dist/`.

## How it is set up

| File | What it does |
| --- | --- |
| `prismora.theme.ts` | Your theme: one seed colour plus surface, corners, density and fonts. |
| `prismora.json` | Project settings for the CLI (framework, theme file, CSS output, pages folder). |
| `src/layouts/Layout.astro` | Imports the CSS in the frontmatter, inlines `noFlashScript` with `is:inline`, and sets `<html mobile>`. |
| `src/pages/index.astro` | Server-rendered `<pm-*>` markup plus one `<script>` that registers the elements and wires the events. |

Change the theme by editing `prismora.theme.ts`, then run `bun run theme` (`prismora theme build`). The `dev` and
`build` scripts run it for you.

## Astro notes

- No framework runtime: Astro ships the elements and a few lines of DOM code.
- Use `is:inline` for the no-flash script so it runs before first paint instead of being bundled.
- Inside React, Vue, Svelte or Solid islands, use that framework's wrapper (`@prismora/elements/react`, `/vue`, `/svelte`, `/solid`).

## Use it outside this repository

1. Copy this folder.
2. In `package.json`, replace every `workspace:*` with the published version (for example `^1.0.0`).
3. Install with your package manager, then run `npm run dev`.

More: [framework setup](https://www.prismora.design/docs/frameworks) · [templates](https://www.prismora.design/examples) ·
[theme generator](https://www.prismora.design/generator)
