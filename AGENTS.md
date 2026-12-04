# Prismora — contributor & agent guide

Prismora is a framework-agnostic design system: one seed color is refracted into
full light/dark/custom themes, five surface styles, and a motion system, delivered
as layered CSS + Lit web components + generated framework wrappers.

What is planned next is in `ROADMAP.md`; what changed in each release is in `CHANGELOG.md` (add a line under
"Unreleased" with every user-visible change; a removal or rename also needs a migration note there).

## Toolchain
- **Bun only** (no Node/pnpm on the dev machine). Use `bun install`, `bun test`, `bun run <script>`, `bunx <bin>`.
- TypeScript strict. Shared config: `tsconfig.base.json`.

## Layout
| Path | Package | Purpose |
|---|---|---|
| `packages/color` | `@prismora/color` | OKLCH palette engine, gamut mapping, contrast (pure TS, zero deps) |
| `packages/tokens` | `@prismora/tokens` | 4-tier tokens (DTCG source) → CSS / TS / JSON / Tailwind |
| `packages/css` | `@prismora/css` | Layered CSS: reset, base, themes, surfaces, components, utilities |
| `packages/motion` | `@prismora/motion` | Motion tokens, spring `linear()` easings, presets |
| `packages/theme` | `@prismora/theme` | `defineTheme()` / `createTheme()`, `ThemeController`, `noFlashScript`; `./browser` is a 3 KB build of the runtime for pages without a bundler |
| `packages/elements` | `@prismora/elements` | Lit web components, `components.json` manifest, `./catalog` (demos + framework snippets), `./patterns` |
| `packages/{react,vue,svelte,solid,angular}` | `@prismora/<fw>` | **Generated** wrappers (`bun run codegen`); never edit by hand |
| `packages/icons` | `@prismora/icons` | 24×24 stroke icons, one named export each (`icon(check)`); `./all` for lookup by name, `./brands` for brand marks, `./meta` for categories and search words. `src/icons.ts`, `brands.ts` and `meta.ts` are **generated** by `bun run icons` from `icons.list.ts` (Lucide and Simple Icons): add names there, never rename or remove one |
| `packages/fonts` | `@prismora/fonts` | Self-hosted OFL variable fonts (`./<font>`, `./pairing-<id>`, `./all.css`); pairings live in `@prismora/tokens` `FONT_PAIRINGS` (applied with `data-font`) |
| `packages/brand` | `@prismora/brand` | Single source of the logo geometry; `tools/build-brand.ts` writes every SVG/favicon copy |
| `packages/mcp` | `@prismora/mcp` | MCP server (stdio); pure tool logic in `src/tools.ts` |
| `packages/cli` | `@prismora/cli` (bin `prismora`) | CLI: interactive `init` (`src/init.ts`: detect, ask, plan, apply; `src/prompt.ts`: dependency-free prompts), theme generate/build/import/export, add, list, tokens, validate, doctor, update. Ships as one Node 20+ bundle (`dist/prismora.js`); source uses `node:` APIs only, never `Bun.*` |
| `apps/site` | — | SvelteKit (adapter-static) docs, showcase, templates, online theme generator. All titles, descriptions, preview images and JSON-LD come from `src/lib/seo.ts` (add new pages there; `tests/seo.test.ts` checks the build) |
| `examples/*` | — | Reference apps, one per framework (react-vite, nextjs, vue-vite, nuxt, sveltekit, solid-vite, angular, astro, html). Each matches what `prismora init` writes and is browser-tested by `tests/frameworks.test.ts` |
| `playgrounds/*` | — | Test fixtures: `html` (kitchen sink for a11y/visual tests), `treeshake` |
| `tests/` | — | Browser tests: frameworks, a11y (axe), visual, site/generator, site-wide crawl, size budgets |

### Inside `packages/elements/src`
| Path | Holds |
|---|---|
| `components/<name>.ts` | One custom element per file (its public entry point, `@prismora/elements/<name>`) |
| `<feature>/` (e.g. `data-table/`) | A large element's internals: `types.ts`, `strings.ts`, `icons.ts` and DOM-free `logic.ts` with unit tests. Keep the element file to state, events and rendering |
| `base.ts`, `components/form-control.ts`, `table-core.ts`, `floating.ts`, `sheet.ts`, … | Shared base classes and helpers used by several elements |
| `shared.ts` | `shared(key, init)`: state that must exist once per page, not once per copy of the package (icon registry, id counter, phone mode, open toasts). Module-level maps that other copies must see go through it |
| `version.ts`, `deprecate.ts` | `VERSION` (written by `tools/version.ts`) and `deprecated(what, since, use)`, the warn-once helper for APIs kept until the next major |
| `field-validity.ts` | Hint / error / required for form controls that build their own markup (not `FormControl`): same markup, ids and timing |
| `named-icon.ts` | `icon` / `icon-start` / `icon-end` attributes: a registered icon rendered as the slot's fallback |
| `remote.ts` | Server data for any element: `RemoteRequest` (debounce, abort, stale-response guard, loading/pending/error, retry), `buildUrl`, `fetchJson`, `pick`, `field` |
| `count.ts` | `formatCount` ("99+") and `countLabel` ("{count} unread") shared by `pm-indicator`, tab and nav item counts |
| `manifest.ts` | The **only** definition of the `components.json` types (`ApiComponent`, `ApiAttribute`); import it, never redeclare |
| `catalog.ts` | Demo markup and `snippet(html, fw, name)`, which converts canonical HTML to each framework (DOM-free) |
| `ai/` | AI answers as components (`@prismora/elements/ai`, drawn by `<pm-ai-response>`). `catalog.ts` (`UI_CATALOG`) is the **only** list of what a model may use: the prompt and JSON Schema (`schema.ts`), the check (`check.ts`) and the renderer (`render.ts`) are generated from it. Add a component there and in `render.ts` (and its element in `load.ts`); `packages/elements/test/ai.test.ts` fails when the renderer sets an attribute the element does not have. No DOM at import, never `innerHTML`, no prop named `type` or `children` |
| `patterns/` | Page templates, **one folder each** (shared page frames: `shell.ts` for app pages, `site.ts` for public pages, `auth.ts` for account pages, `store.ts` for store pages): `patterns/<id>/index.ts` (`definePattern({ source, data, behavior })`), `data.ts` (typed sample data, `export const data`), `behavior.ts` (`export function setup(root, data): () => void`, DOM and element APIs only: no framework imports, no `innerHTML`; elements by `data-ref`, buttons by `data-action`). `source` is markup with bindings: `{{path}}`, `<template each="list" as="item">`, `<template if="path">` (nothing else; `expand()` fills them, `snippet(source, fw, name, { data, behavior })` compiles them per framework). States: `data-state` on a region, `data-show` on its parts. After editing a `data.ts` or `behavior.ts` run `bun run build:patterns` (writes `patterns/sources.ts`, the text the CLI hands to apps; a test fails when stale). New templates use layout classes from `packages/css/src/layout.css`, not inline styles (at most two `style` attributes, `--pm-*` only); `PATTERN_ROUTES` maps app paths to templates for the prototype previews. Rules: double-quoted attributes (single quotes only around JSON), no comments or scripts, one `h1` and one `main`, ids only where referenced (`packages/mcp/test/patterns.test.ts` checks all of it) |
| `styles/` | **Generated** from `packages/css` by `tools/build-css.ts`; never edit |

## Commands
| Command | Does |
|---|---|
| `bun run build` | brand → CSS → elements → manifest → wrapper codegen → theme browser runtime → CLI bundle |
| `bun run typecheck` | all packages, MCP/CLI and every wrapper (svelte-check included) |
| `bun run test` | unit tests (`packages/*/test`) |
| `bun run build:apps` | builds the 9 reference apps in `examples/` and the site |
| `bun run build:thumbs` | gallery thumbnails (`apps/site/static/thumbs`, committed): every template, and every component's demo for the components page. Rerun after changing a template or a catalog demo; `bun run build:thumbs templates` or `components` does one of the two (needs the built site; `tests/seo.test.ts` fails when stale) |
| `bun run test:e2e` | browser tests in `tests/` (needs `build:apps`; Chrome at `/usr/bin/google-chrome` or `CHROME_PATH`). `BROWSER=firefox` or `BROWSER=webkit` runs a suite in that engine (Playwright's builds: `bunx playwright-core install firefox webkit`). Write tests for all three: open the browser with `launch()` from `tests/serve.ts`, use its `tap()`, `settle()`, `clipboardText()`, `copyText()` and `hydrated()` instead of fixed pauses and synthetic clipboard or touch events, and measure sideways overflow against `documentElement.clientWidth` (Chrome's phone emulation widens `innerWidth` to the content and hides it) |
| `bun run lint` | Biome with a small rule set (`biome.json`): unused code, duplicate keys, unreachable code. No formatting |
| `bun run check` | everything above, in order. Needs several GB of memory: on a small machine run the suites one at a time (`bun test tests/<suite>.test.ts`); CI (`.github/workflows/ci.yml`) runs them all on every push |
| `bun run dev` | docs site dev server |
| `bun run pack` | compiled packages in `.publish/`, tarballs for npm (see `docs/RELEASING.md`) |
| `bun tools/test-apps.ts [app…]` | fresh apps from each framework's own starter in `testing/` (git-ignored): init, add, doctor, production build, Chrome test. Not part of `check` (network, ~1 GB per app); run before a release |

When a component API changes: edit `packages/elements/src`, then `bun run build` (manifest + wrappers regenerate),
update its demo in `packages/elements/src/catalog.ts`. Intentional visual changes: `bun run test:update-screenshots`.

## Tree-shaking architecture (keep it intact)
- One element (or parent + children) per file in `packages/elements/src/components/<name>.ts`; it calls
  `defineElement(tag, Class)` at the bottom, so importing `@prismora/elements/<name>` registers exactly that element.
- Component CSS lives in `packages/css/src/components/<name>.css`, one file per component. Add the name to `ORDER` in
  `tools/build-css.ts` (the build fails otherwise); it generates `packages/elements/src/styles/<name>.ts` for shadow roots.
  Elements import only the stylesheets they render (`foundation` comes from `PmElement`).
- Light-DOM elements pass their CSS to `defineElement(tag, Class, [css])` so it is adopted by the document on first use.
- `toast.ts`, `id.ts`, `register.ts`, `floating.ts` must stay free of Lit and of side effects (the toast budget test checks it).
- New elements: add to `registry.ts` (`TAGS`) and `index.ts`, add a catalog entry (the MCP test fails if one is missing),
  and cover behaviour in `tests/components.test.ts` (fixture: `tests/fixtures/components.html`).
  First run `bun tools/inventory.ts <name>`: a class, utility or helper for it may exist already.
- CSS of markup that only the element's script builds goes in `ELEMENT_ONLY` in `tools/build-css.ts`: it ships with
  the element and as `components/<name>.css`, not in `prismora.css`. Keep a file in the bundle only when its classes
  are useful on plain HTML (`.pm-status`, `.pm-result`).
- An element that draws many items in a row (marquee, kanban) must not let them set its width: `contain: inline-size`
  with `inline-size: 100%` on the host, or it widens any grid or flex parent.
- Helpers live in `packages/elements/src/utils/<file>.ts` (`@prismora/elements/utils/<file>`): no imports from Lit or
  the elements, nothing at import time, a no-op without a document, and anything that listens returns its own undo
  function. Tests: `packages/elements/test/utils.test.ts` (pure) and `tests/utils.test.ts` (browser).
- Opt-in utility classes are generated from the list in `tools/utilities-css.ts` (also the source of the table on
  the site); the build fails if one repeats a class of the core CSS.
- Icons: one named export each in `packages/icons/src/icons.ts`; never import `@prismora/icons/all` from library code.
- Typography: families are roles (`--pm-font-sans` UI, `-display` headings, `-serif`, `-mono`, `-body` long-form text). Use tokens and `.pm-*` text utilities; never hard-code font names in components. A new pairing goes in `FONT_PAIRINGS` and its `packages/fonts/css/pairing-<id>.css` (the fonts test checks they match).
- `tests/treeshake.test.ts` builds real Vite bundles per import and enforces per-import budgets.

## CSS conventions (from Modern Web Guidance)
- Token prefix `--pm-`. Tiers: primitive → semantic → UI → component.
- Layer order: `@layer pm.reset, pm.base, pm.themes, pm.components, pm.utilities;`
- Read only tokens that exist: a misspelt `var(--pm-…)` silently falls back. `packages/elements/test/contract.test.ts` fails on a theme-wide token (`--pm-color-*`, `-space-*`, `-radius-*`, `-font-*`, `-duration-*`, `-ease-*`, `-elevation-*`) that nothing defines.
- Use `:where()` to keep specificity flat; no BEM; no `*` global resets; logical properties.
- Generate palettes in JS (`@prismora/color`). Do **not** derive tints with CSS relative-color lightness;
  runtime tints use `color-mix(in oklab, …)` — never `in oklch` when mixing with white/black/gray.
- Contrast: text ≥ 4.5:1, UI boundaries/state indicators ≥ 3:1. Provide `@media (forced-colors: active)` fallbacks.
- Web components are themed via inherited custom properties, `::part`, and `:state()`. Never `:host-context()`.
- Motion: animate `transform`/`opacity`; handle `prefers-reduced-motion` per rule (nest the media query);
  never globally zero animation durations; always preserve the final state.

## Mobile (one markup, two modes)
- Default is responsive web. `mobile` (attribute on `<html>`, an area or a component; `setMobile(true)` in JS) turns on native-style patterns on phones. Resolve it with `isMobile(el)` / `isCompact(el)` from `packages/elements/src/sheet.ts`, never read `matchMedia` directly in a component.
- Bottom sheets use `[data-sheet]` (`sheet.css`) and `enableSheetDrag()`; component-specific phone layouts use `mobile-variant`.
- Never add separate mobile components; adapt the existing one. Touch gestures (`pm-list-item` swipe actions,
  `pm-pull-refresh`, sheet drag) always have a non-gesture path: focus, an invoker command or a method.
- `tests/mobile.test.ts` covers both modes on an iPhone profile.
- Native mode is for touch devices: it changes phones (under 40rem) and tablets (40 to 64rem), never desktops. Size
  classes come from `appSize()` / `onAppSize()` in `packages/elements/src/app/layout.ts`.
- App shell: `<pm-app>` (light DOM, no Lit, never moves or wraps children) resolves `data-size`, `data-native` and
  `data-nav` and sets `presentation` on its `pm-nav`; all layout is CSS in `packages/css/src/components/app.css`
  keyed on those attributes, with class-only fallbacks for pages without the element. `<pm-app-bar>` is the bar.
  Any change to the shell must keep `tests/app.test.ts` green (phone, tablet, desktop × web, native, plus axe).
- Source comments in `packages/css/src` are stripped from the build (`stripComments` in `tools/build-css.ts`): write
  as many as the code needs, they cost nothing.

## Browser support policy
- Baseline **Widely available** features: use freely.
- Newly available / limited features are **progressive enhancement only**, each with a fallback:
  customizable select (`appearance: base-select`), anchor positioning, container style queries,
  scroll-driven animations, `sibling-index()`, `corner-shape`, `interpolate-size`.
- Fallbacks must be lightweight custom CSS/JS (no polyfill dependencies) unless agreed otherwise.

## Component API contract (every component)
`variant` (solid|soft|outline|ghost|link) · `tone` (accent|secondary|neutral|success|warning|danger|info) ·
`size` (xs|sm|md|lg|xl) · `surface` (flat|outline|gradient|glass|neumorphic) · `radius` · `density` · `motion`.
Same names in HTML attributes, CSS `data-*` class API, and every framework wrapper.
Icons by name: `icon-start` / `icon-end` where a component has start/end slots, `icon` where it has one icon
slot (`pm-button`'s boolean `icon` means icon-only). Every form control has `label`, `hint`, `error`, `required`,
`disabled` and a form value; interactive components have `disabled`.

## Style controls (nothing about a surface is fixed)
Shadows, borders and what each surface is made of are **style controls**: one custom property each, listed once in
`packages/theme/src/controls.ts` (`STYLE_CONTROLS`, `STYLE_COLORS`). The theme builder, the saved preferences
(`ThemeController.tune()`), the generator, the site's Display settings and the docs table all read that list.
- The system never declares a control. The CSS that reads it carries what applies when it is not set:
  `var(--pm-border-width, 1px)`. So a control set in a theme, on a section or by a visitor always wins.
- In component CSS: borders are `var(--pm-border-width, 1px) solid …`, shadows are `--pm-elevation-*` or `--pm-sf-*`
  (never offsets and blurs written by hand: they would not follow the light direction, depth or strength).
- A new tunable value means a new entry in that list, read with a fallback equal to its `default`.
  `packages/theme/test/controls.test.ts` fails when the list and the CSS disagree, and `tests/style-controls.test.ts`
  checks in a real browser that every control changes what is drawn.
- A custom property is worked out on the element that declares it, so everything built from the controls (the shadow
  numbers, the elevations, the `--pm-sf-*` tokens) is declared again on `[data-surface]` and on each named theme.

Server data (`remote.ts`): elements that list or search data take `src` (URL template, `{query}` / `{value}`
placeholders, JSON response) **or** a `loader` property (`async (query, { signal }) => data`), a `*-path` attribute
for where the list sits in the response, `*-key` attributes for field names, and a `map*` property for full
control. They debounce typing, abort superseded requests, ignore stale responses, show loading / error + Retry,
and fire `pm-load` / `pm-load-error`. Today: combobox, command, data-table (server paging/sort/filter, `total-path`),
select (options once) and tree (lazy children). Never fetch in a component without `RemoteRequest` or an abort signal.

Counts: `count`, `max` (default 99 → "99+"), hidden at 0 unless `show-zero`, and `count-label` / `label` with
`{count}` for screen readers; the visual badge is `aria-hidden`. Use `pm-indicator` to put a count or dot on any
icon, button or avatar.

Rules that tests enforce:
- Elements must stay importable without a DOM (SSR): extend `SafeHTMLElement`/`PmElement`, never bare `HTMLElement`; touch `document` only inside methods.
- Inherited tokens that use `var()` resolve where they are declared: anything derived from colours must be
  re-declared in every theme scope (`buildThemeCss` does this for `--pm-tone-*` and elevations).
- Svelte 5 wrappers take named slots as snippet props (`{#snippet footer()}`), because Svelte drops `slot="…"` through components.
- Every page must pass axe (WCAG 2.2 AA), including 24×24 px minimum targets.
- Docs come from JSDoc (`packages/elements/test/docs.test.ts`): the first paragraph is a one-sentence summary
  (20–200 chars) used as the page intro, in llms.txt and in tooltips; details go in later paragraphs. Every
  attribute, event, slot and CSS part needs a description; attributes shared through base classes are described
  there (or in `SHARED_DOCS` in `tools/manifest.ts`). Enum attribute values are read from string-literal type
  aliases in the source; arrays and objects are typed `json` with their TypeScript type.
- Every site page, desktop and phone (`tests/site-crawl.test.ts`): no script errors, no broken links or anchors,
  no leaked `undefined`/`[object Object]`/raw Markdown, one h1, unique ids, no sideways scrolling on phones.
- Templates are tested like an app (`tests/templates.test.ts`, against the built site): none is wider than the
  screen at 320, 820, 1280 and 1920 px, an app page highlights its own navigation item, each declared state shows,
  and for a template with a behaviour module every control is clicked and its effect asserted. Add such a block
  when you add a behaviour module. `tools/check-templates.ts` (in `bun run typecheck`) compiles the generated React
  and Solid pages strictly.
- `@prismora/react` loads its element after the first render, so props must not depend on the element being
  defined: text, numbers and `true` go out as the element's attributes, objects and `false` as properties after
  definition (`createComponent` in `tools/codegen-wrappers.ts`; `tests/react-wrapper.test.ts` renders before
  definition). When a test app only checks "registered and styled", it does not catch a lost prop: assert what the
  user sees.

## Resource-safety notes
- `packages/mcp` registers tools through a loosely typed `tool()` alias. Do not switch back to the SDK's generic
  `server.registerTool` typing: its zod-shape inference makes `tsc` use more than 3 GB of RAM and can freeze dev machines.
  Inputs are still validated at runtime by the zod schemas.
- Run heavy checks one at a time (typecheck, site build, browser tests), not in parallel.
