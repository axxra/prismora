# Prismora × Solid (Vite)

A reference app showing a complete Prismora setup in Solid (Vite). The files are what
`npx @prismora/cli init` writes for this framework; the page uses typed components with two-way binding, a toast, a
light/dark toggle that remembers the choice, and native phone patterns.

## Run it

```sh
bun install          # from the repository root
cd examples/solid-vite
bun run dev
```

`bun run build` writes the production build to `dist/`.

## How it is set up

| File | What it does |
| --- | --- |
| `prismora.theme.ts` | Your theme: one seed colour plus surface, corners, density and fonts. |
| `prismora.json` | Project settings for the CLI (framework, theme file, CSS output, pages folder). |
| `src/main.tsx` | Imports the CSS, registers the elements and icons it uses, then renders `<pm-*>` with `prop:` bindings and `onPm-*` event handlers. |
| `index.html` | `<html mobile>` and the inline no-flash script. |

Change the theme by editing `prismora.theme.ts`, then run `bun run theme` (`prismora theme build`). The `dev` and
`build` scripts run it for you.

## Solid (Vite) notes

- Set live properties with `prop:value` / `prop:checked` (attributes only set the initial value).
- Listen to custom events with `onPm-input` (Solid lowercases what follows `on`, so it listens for `pm-input`; works in Solid 1 and 2). `onClick` works for native events.
- Importing from `@prismora/elements/solid` brings the JSX typings for every `<pm-*>` tag.

## Use it outside this repository

1. Copy this folder.
2. In `package.json`, replace every `workspace:*` with the published version (for example `^1.0.0`).
3. Install with your package manager, then run `npm run dev`.

More: [framework setup](https://www.prismora.design/docs/frameworks) · [templates](https://www.prismora.design/examples) ·
[theme generator](https://www.prismora.design/generator)
