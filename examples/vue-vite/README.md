# Prismora × Vue 3 (Vite)

A reference app showing a complete Prismora setup in Vue 3 (Vite). The files are what
`npx @prismora/cli init` writes for this framework; the page uses typed components with two-way binding, a toast, a
light/dark toggle that remembers the choice, and native phone patterns.

## Run it

```sh
bun install          # from the repository root
cd examples/vue-vite
bun run dev
```

`bun run build` writes the production build to `dist/`.

## How it is set up

| File | What it does |
| --- | --- |
| `prismora.theme.ts` | Your theme: one seed colour plus surface, corners, density and fonts. |
| `prismora.json` | Project settings for the CLI (framework, theme file, CSS output, pages folder). |
| `src/main.ts` | Imports the CSS, registers the icons, mounts the app. |
| `src/App.vue` | `v-model` on `Input` and `Switch`, a toast, and the light/dark toggle. |
| `vite.config.ts` | `isCustomElement: (tag) => tag.startsWith('pm-')`, so Vue leaves `<pm-*>` to the browser. |
| `index.html` | `<html mobile>` and the inline no-flash script. |

Change the theme by editing `prismora.theme.ts`, then run `bun run theme` (`prismora theme build`). The `dev` and
`build` scripts run it for you.

## Vue 3 (Vite) notes

- Without `isCustomElement`, Vue warns "Failed to resolve component: pm-…" for raw tags.
- Slots: `<div slot="footer">` (the native slot attribute, not `v-slot`).
- Events: `@pm-change` on raw tags; the wrappers also emit `update:modelValue` for `v-model`.

## Use it outside this repository

1. Copy this folder.
2. In `package.json`, replace every `workspace:*` with the published version (for example `^1.0.0`).
3. Install with your package manager, then run `npm run dev`.

More: [framework setup](https://www.prismora.design/docs/frameworks) · [templates](https://www.prismora.design/examples) ·
[theme generator](https://www.prismora.design/generator)
