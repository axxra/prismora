# Prismora × React (Vite)

A reference app showing a complete Prismora setup in React (Vite). The files are what
`npx @prismora/cli init` writes for this framework; the page uses typed components with two-way binding, a toast, a
light/dark toggle that remembers the choice, and native phone patterns.

## Run it

```sh
bun install          # from the repository root
cd examples/react-vite
bun run dev
```

`bun run build` writes the production build to `dist/`.

## How it is set up

| File | What it does |
| --- | --- |
| `prismora.theme.ts` | Your theme: one seed colour plus surface, corners, density and fonts. |
| `prismora.json` | Project settings for the CLI (framework, theme file, CSS output, pages folder). |
| `src/main.tsx` | Imports the CSS (foundation, font pairing, generated theme), registers the icons it uses, mounts the app. |
| `src/App.tsx` | Typed wrappers from `@prismora/elements/react` (`onPmInput`, `onPmChange`), a toast, and the light/dark toggle. |
| `index.html` | `<html mobile>` for native phone patterns, and the inline no-flash script right after `<meta charset>`. |

Change the theme by editing `prismora.theme.ts`, then run `bun run theme` (`prismora theme build`). The `dev` and
`build` scripts run it for you.

## React (Vite) notes

- React 19 also accepts raw `<pm-*>` tags, but the wrappers add types, camelCase event props and lazy registration.
- Custom events are `onPm<Event>`: `onPmInput`, `onPmChange`, `onPmOpenChange`.
- Slots are plain attributes: `<div slot="footer">` inside `<Card>`.

## Use it outside this repository

1. Copy this folder.
2. In `package.json`, replace every `workspace:*` with the published version (for example `^1.0.0`).
3. Install with your package manager, then run `npm run dev`.

More: [framework setup](https://www.prismora.design/docs/frameworks) · [templates](https://www.prismora.design/examples) ·
[theme generator](https://www.prismora.design/generator)
