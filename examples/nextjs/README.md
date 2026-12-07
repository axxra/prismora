# Prismora × Next.js (App Router)

A reference app showing a complete Prismora setup in Next.js (App Router). The files are what
`npx @prismora/cli init` writes for this framework; the page uses typed components with two-way binding, a toast, a
light/dark toggle that remembers the choice, and native phone patterns.

## Run it

```sh
bun install          # from the repository root
cd examples/nextjs
bun run dev
```

`bun run build` writes the production build to `out/ (static export)`.

## How it is set up

| File | What it does |
| --- | --- |
| `prismora.theme.ts` | Your theme: one seed colour plus surface, corners, density and fonts. |
| `prismora.json` | Project settings for the CLI (framework, theme file, CSS output, pages folder). |
| `app/layout.tsx` | Imports the CSS, inlines `noFlashScript` in `<head>`, and sets `suppressHydrationWarning` and `mobile=""` on `<html>`. |
| `app/page.tsx` | A Server Component that renders the client component. |
| `app/profile.tsx` | `'use client'`: state, events, icons and the `ThemeController` (created in `useEffect`). |
| `next.config.ts` | `output: 'export'` for static hosting. `transpilePackages` is needed only inside this monorepo. |

Change the theme by editing `prismora.theme.ts`, then run `bun run theme` (`prismora theme build`). The `dev` and
`build` scripts run it for you.

## Next.js (App Router) notes

- The wrappers are marked `'use client'` and register elements in the browser, so you can import them from Server Components.
- `suppressHydrationWarning` on `<html>` is required: the no-flash script sets `data-mode` before React hydrates.
- Create `ThemeController` in `useEffect`, never during render: it reads `localStorage`.
- Pages Router: import the CSS in `pages/_app.tsx` and put the script in `pages/_document.tsx` `<Head>`.

## Use it outside this repository

1. Copy this folder.
2. In `package.json`, replace every `workspace:*` with the published version (for example `^1.0.0`).
3. Install with your package manager, then run `npm run dev`.

More: [framework setup](https://www.prismora.design/docs/frameworks) · [templates](https://www.prismora.design/examples) ·
[theme generator](https://www.prismora.design/generator)
