# Prismora × SvelteKit

A reference app showing a complete Prismora setup in SvelteKit. The files are what
`npx @prismora/cli init` writes for this framework; the page uses typed components with two-way binding, a toast, a
light/dark toggle that remembers the choice, and native phone patterns.

## Run it

```sh
bun install          # from the repository root
cd examples/sveltekit
bun run dev
```

`bun run build` writes the production build to `build/ (adapter-static)`.

## How it is set up

| File | What it does |
| --- | --- |
| `prismora.theme.ts` | Your theme: one seed colour plus surface, corners, density and fonts. |
| `prismora.json` | Project settings for the CLI (framework, theme file, CSS output, pages folder). |
| `src/routes/+layout.svelte` | Imports the CSS once for every page and registers icons. |
| `src/routes/+page.svelte` | `bind:value`, `bind:checked`, a `footer` snippet, a toast and the light/dark toggle. |
| `src/app.html` | `<html mobile>` and the inline no-flash script before `%sveltekit.head%`. |

Change the theme by editing `prismora.theme.ts`, then run `bun run theme` (`prismora theme build`). The `dev` and
`build` scripts run it for you.

## SvelteKit notes

- Named slots are snippet props (`{#snippet footer()}`): Svelte 5 does not forward `slot="…"` through components.
- Create `ThemeController` in `onMount`; the wrappers themselves are SSR-safe.
- The documentation site (apps/site) is built with Fyrqo (see examples/fyrqo for the small version).

## Use it outside this repository

1. Copy this folder.
2. In `package.json`, replace every `workspace:*` with the published version (for example `^1.0.0`).
3. Install with your package manager, then run `npm run dev`.

More: [framework setup](https://www.prismora.design/docs/frameworks) · [templates](https://www.prismora.design/examples) ·
[theme generator](https://www.prismora.design/generator)
