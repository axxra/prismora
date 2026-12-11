# Prismora × Angular

A reference app showing a complete Prismora setup in Angular. The files are what
`npx @prismora/cli init` writes for this framework; the page uses typed components with two-way binding, a toast, a
light/dark toggle that remembers the choice, and native phone patterns.

## Run it

```sh
bun install          # from the repository root
cd examples/angular
bun run dev
```

`bun run build` writes the production build to `dist/browser/`.

## How it is set up

| File | What it does |
| --- | --- |
| `prismora.theme.ts` | Your theme: one seed colour plus surface, corners, density and fonts. |
| `prismora.json` | Project settings for the CLI (framework, theme file, CSS output, pages folder). |
| `src/styles.css` | `@import`s the CSS: foundation, font pairing, generated theme. |
| `src/main.ts` | Registers the elements and icons it uses, then bootstraps the app. |
| `src/app/app.ts` | `CUSTOM_ELEMENTS_SCHEMA` for `<pm-*>`, `PRISMORA_FORMS` for `[(ngModel)]`, signals and the light/dark toggle. |
| `src/index.html` | `<html mobile>` and the inline no-flash script. |
| `tsconfig.json` | `paths` maps `@prismora/elements/angular` to its source, which is needed only inside this monorepo. |

Change the theme by editing `prismora.theme.ts`, then run `bun run theme` (`prismora theme build`). The `dev` and
`build` scripts run it for you.

## Angular notes

- Add `schemas: [CUSTOM_ELEMENTS_SCHEMA]` (from `@angular/core`) to every standalone component that uses `<pm-*>` tags.
- `PRISMORA_FORMS` provides `ControlValueAccessor`s, so `ngModel`, `formControl` and `formControlName` work on inputs, selects, switches and the rest.
- Bind attributes that are not inputs with `[attr.icon-start]`.

## Use it outside this repository

1. Copy this folder.
2. In `package.json`, replace every `workspace:*` with the published version (for example `^1.0.0`).
3. Install with your package manager, then run `npm run dev`.

More: [framework setup](https://www.prismora.design/docs/frameworks) · [templates](https://www.prismora.design/examples) ·
[theme generator](https://www.prismora.design/generator)
