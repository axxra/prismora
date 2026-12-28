# Prismora — contributor & agent guide

Prismora is a framework-agnostic design system: one seed color is refracted into
full light/dark/custom themes, five surface styles, and a motion system, delivered
as layered CSS + Lit web components + generated framework wrappers.

What is planned next is in `ROADMAP.md`; what changed in each release is in `CHANGELOG.md` (add a line under
"Unreleased" with every user-visible change; a removal or rename also needs a migration note there).
A feature and its docs change in one pull request: CI (`tools/feature-docs.ts`) fails a PR that adds a changelog line
outside "Fixes" and "Dependencies" without changing the docs (site pages, READMEs, llms.txt, the element JSDoc or
demos), or a **Migration** note without the upgrade guide (`apps/site/src/routes/docs/upgrading`). A line that
needs no docs says why, inside it: `<!-- docs: none, <reason> -->` (hidden on the site and in the release notes).

## Toolchain
- **Bun only** (no Node/pnpm on the dev machine). Use `bun install`, `bun test`, `bun run <script>`, `bunx <bin>`.
- TypeScript strict. Shared config: `tsconfig.base.json`.

## Layout
| Path | Package | Purpose |
|---|---|---|
| `packages/elements` | `@prismora/elements` | **The one package apps install** ([decision](docs/rfcs/0001-one-package.md)): Lit web components, `components.json` manifest, `./catalog` (demos + framework snippets), `./patterns`, and the subpaths below |
| `packages/elements/css` | `@prismora/elements/css` | Layered CSS: reset, base, themes, surfaces, components, utilities (`css/src` → built `css/dist`) |
| `packages/elements/src/color` | `@prismora/elements/color` | OKLCH palette engine, gamut mapping, contrast (pure TS, zero deps) |
| `packages/elements/src/tokens` | `@prismora/elements/tokens` | 4-tier tokens (DTCG source) → CSS / TS / JSON / Tailwind |
| `packages/elements/src/motion` | `@prismora/elements/motion` | Motion tokens, spring `linear()` easings, presets |
| `packages/elements/src/theme` | `@prismora/elements/theme` | `defineTheme()` / `createTheme()`, `ThemeController`, `noFlashScript`; `./theme/browser` is a ≈4.5 KB build of the runtime for pages without a bundler |
| `packages/elements/src/{react,vue,svelte,solid,angular}` | `@prismora/elements/<fw>` | **Generated** wrappers (`bun run codegen`); never edit by hand. Each framework is an optional peer dependency; each has its own `tsconfig.<fw>.json` |
| `packages/icons` | `@prismora/icons` | 24×24 stroke icons, one named export each (`icon(check)`); `./all` for lookup by name, `./brands` for brand marks, `./meta` for categories and search words. `src/icons.ts`, `brands.ts` and `meta.ts` are **generated** by `bun run icons` from `icons.list.ts` (Lucide and Simple Icons): add names there, never rename or remove one |
| `packages/fonts` | `@prismora/fonts` | Self-hosted OFL variable fonts (`./<font>`, `./pairing-<id>`, `./all.css`); pairings live in `@prismora/elements/tokens` `FONT_PAIRINGS` (applied with `data-font`) |
| `packages/brand` | `@prismora/brand` | Single source of the logo geometry; `tools/build-brand.ts` writes every SVG/favicon copy |
| `packages/mcp` | `@prismora/mcp` | MCP server (stdio); pure tool logic in `src/tools.ts` |
| `packages/create-prismora` | `npm create prismora` and `bun create prismora` forward to the matching CLI’s `init` command |
| `packages/cli` | `@prismora/cli` (bin `prismora`) | CLI: interactive `init` (`src/init.ts`: detect, ask, plan, apply; `src/prompt.ts`: dependency-free prompts), theme generate/build/import/export, add, list, tokens, validate, doctor, update. Ships as one Node 20+ bundle (`dist/prismora.js`); source uses `node:` APIs only, never `Bun.*` |
| `apps/site` | — | Fyrqo (adapter-static) docs, showcase, templates, online theme generator. All titles, descriptions, preview images and JSON-LD come from `src/lib/seo.ts` (add new pages there; `tests/seo.test.ts` checks the build) |
| `examples/*` | — | Reference apps, one per framework (fyrqo, react-vite, nextjs, vue-vite, nuxt, sveltekit, solid-vite, angular, astro, html). Each matches what `prismora init` writes and is browser-tested by `tests/frameworks.test.ts` |
| `playgrounds/*` | — | Test fixtures: `html` (kitchen sink for a11y/visual tests), `treeshake` |
| `tests/` | — | Browser tests: frameworks, a11y (axe), visual, site/generator, site-wide crawl, size budgets |

### Inside `packages/elements/src`
| Path | Holds |
|---|---|
| `components/<name>.ts` | One custom element per file (its public entry point, `@prismora/elements/<name>`) |
| `<feature>/` (e.g. `data-table/`) | A large element's internals: `types.ts`, `strings.ts`, `icons.ts` and DOM-free `logic.ts` with unit tests. Keep the element file to state, events and rendering |
| `light-element.ts` (native controls), `base.ts` (shadow controls), `components/form-control.ts`, `table-core.ts`, `floating.ts`, `sheet.ts`, … | Shared base classes and helpers used by several elements |
| `shared.ts` | `shared(key, init)`: state that must exist once per page, not once per copy of the package (icon registry, id counter, phone mode, open toasts). Module-level maps that other copies must see go through it |
| `version.ts`, `deprecate.ts` | `VERSION` (written by `tools/version.ts`) and `deprecated(what, since, use)`, the warn-once helper for APIs kept until the next major |
| `warn.ts` | `warnOnce(text)`, and `usable(el, name, value, ok)`: a setting that cannot be used gives nothing and says so once in the console, and the element draws with its default |
| `local-date.ts` | Days are days, without a time zone: `localDate`, `localDay`, `dayOf` (the day in `min`, `max` or `date`), `localDateText` and `localTimeText` (what people type), and `dateFormat` for every date an element writes, which is Gregorian in every language |
| `field-validity.ts` | Hint / error / required for form controls that build their own markup (not `FormControl`): same markup, ids and timing |
| `named-icon.ts` | `icon` / `icon-start` / `icon-end` attributes: a registered icon rendered as the slot's fallback |
| `remote.ts` | Server data for any element: `RemoteRequest` (debounce, abort, stale-response guard, loading/pending/error, retry), `buildUrl`, `fetchJson`, `pick`, `field` |
| `slot.ts` | `showFilled`: the `slotchange` handler that draws the box around a slot only while something is in it (actions, extra, footer regions) |
| `whole-label.ts` | `wholeLabel`: the styles of an element that is its label (badge, status, copy and share button). It counts with the whole label in a row or a table, and breaks where it is as wide as what holds it |
| `no-element.ts` | What `#element/*` (package.json `imports`) gives the wrappers for their element on a worker or an edge function, which has no `HTMLElement`: nothing. The wrapper draws its tag there |
| `count.ts` | `formatCount` ("99+") and `countLabel` ("{count} unread") shared by `pm-indicator`, tab and nav item counts |
| `attribute-properties.ts` | Typed properties for elements that are not built on Lit: `attributeProperties(Class, ATTRS)` and `AttributeProps<typeof ATTRS>`; `inheritedBoolean` / `switchedOff` for `mobile` |
| `locale.ts` | `localeOf` / `elementLocale`: the locale an element formats with (its own, the nearest `lang`, the browser's), safe against tags `Intl` cannot read |
| `reduced-motion.ts`, `byte-size.ts`, `csv-field.ts`, `is-mac.ts`, `indent.ts` | One rule each, in a module small enough for any element to import: does this element move (`data-motion`, then the system), a file size as text, a CSV cell safe for spreadsheets, Apple keyboard or not, text moved right line by line (the template frames and the catalog's snippets). Use them; do not write the check again |
| `manifest.ts` | The **only** definition of the `components.json` types (`ApiComponent`, `ApiAttribute`); import it, never redeclare |
| `catalog.ts` | Demo markup and `snippet(html, fw, name)`, which converts canonical HTML to each framework (DOM-free). `bun run manifest` generates `catalog-data.ts` from the element definitions. |
| `ai/` | AI answers as components (`@prismora/elements/ai`, drawn by `<pm-ai-response>`). `catalog.ts` (`UI_CATALOG`) is the **only** list of what a model may use: the prompt and JSON Schema (`schema.ts`), the check (`check.ts`) and the renderer (`render.ts`) are generated from it. Add a component there and in `render.ts` (and its element in `load.ts`); `packages/elements/test/ai.test.ts` fails when the renderer sets an attribute the element does not have. No DOM at import, never `innerHTML`, no prop named `type` or `children` |
| `patterns/` | Page templates, **one folder each** (shared page frames: `shell.ts` for app pages, `site.ts` for public pages, `auth.ts` for account pages, `store.ts` for store pages): `patterns/<id>/index.ts` (`definePattern({ source, data, behavior })`), `data.ts` (typed sample data, `export const data`), `behavior.ts` (`export function setup(root, data): () => void`, DOM and element APIs only: no framework imports, no `innerHTML`; elements by `data-ref`, buttons by `data-action`). `source` is markup with bindings: `{{path}}`, `<template each="list" as="item">`, `<template if="path">` (nothing else; `expand()` fills them, `snippet(source, fw, name, { data, behavior })` compiles them per framework). States: `data-state` on a region, `data-show` on its parts. After editing a `data.ts` or `behavior.ts` run `bun run build:patterns` (writes `patterns/sources.ts` with the CLI support files and their generated registrations, and `packages/cli/src/template-icons.ts` with the icons for standalone HTML. A test fails when stale). New templates use layout classes from `packages/elements/css/src/layout.css`, not inline styles (at most two `style` attributes, `--pm-*` only); `PATTERN_ROUTES` maps app paths to templates for the prototype previews. Rules: double-quoted attributes (single quotes only around JSON), no comments or scripts, one `h1` and one `main`, ids only where referenced (`packages/mcp/test/patterns.test.ts` checks all of it) |
| `styles/` | **Generated** from `packages/elements/css` by `tools/build-css.ts`; never edit |

## Commands
| Command | Does |
|---|---|
| `bun run build` | brand → CSS → templates → elements → manifest → wrapper codegen → theme browser runtime → CLI bundle → test registry (`tools/registry.json`). The CSS that ships has no comments or indentation (`tools/css-minify.ts`); the standalone bundle is built with Lit's production build |
| `bun run build:patterns` | refresh the template sources and the standalone HTML icon list in `packages/cli/src/template-icons.ts`. Both files are generated. |
| `bun run typecheck` | all packages, MCP/CLI, the browser tests in `tests/` (`tsconfig.tests.json`), every wrapper (svelte-check included) and the generated template pages. `bun run typecheck:site` checks the site |
| `bun run test` | unit tests (`packages/*/test`, the site's, and the checks in `tools/*.test.ts`) |
| `bun run build:figma` | writes light and dark DTCG files in `dist/figma` from the same theme tokens |
| `bun run build:apps` | builds the 10 reference apps in `examples/` and the site |
| `bun run test:e2e` | browser tests in `tests/` (needs `build:apps`; Chrome at `/usr/bin/google-chrome` or `CHROME_PATH`). `BROWSER=firefox` or `BROWSER=webkit` runs a suite in that engine (Playwright's builds: `bunx playwright-core install firefox webkit`). Write tests for all three: open the browser with `launch()` from `tests/serve.ts`, use its `tap()`, `eventually()`, `until()`, `updated()`, `settle()`, `arrived()`, `clipboardText()`, `copyText()` and `hydrated()` instead of fixed pauses and synthetic clipboard or touch events (a fixed `waitForTimeout()` only to show that something does not happen, with a comment: `tools/waits.test.ts` holds the count per file, and it only goes down), and measure sideways overflow against `documentElement.clientWidth` (Chrome's phone emulation widens `innerWidth` to the content and hides it) |
| `bun run lint` | Biome with a small rule set (`biome.json`): unused code, duplicate keys, unreachable code. No formatting |
| `bun run preflight` | **before every push**: what CI's `check` job runs, as one command (install, build, generated files unchanged, both type-checks, lint, feature docs against `origin/main`, unit tests, pack). Every step runs, each one's output is in `.preflight/<step>.log`, and the last line is `PREFLIGHT OK`, `PREFLIGHT FAILED: <steps>` or `PREFLIGHT INCOMPLETE: <steps>` (a step that could not run here). `--browser` adds `build:apps` and every Chrome suite of CI, one at a time; `--engines` the Firefox and WebKit suites (`--engines=webkit` for one); suite names after the flags choose suites (`--browser mobile components`); `--slow` keeps each browser suite to one processor thread, about what CI's runner gives it (`taskset`, Linux; `--slow=2` for two); `--codeql` runs GitHub's code scanning itself (`tools/codeql.ts`: the CodeQL CLI and Node.js, five to ten minutes), for a push that touches source. `PREFLIGHT_WRAP="<command>"` is put in front of every step (a memory limit, a lock). The steps are checked against `ci.yml` by `packages/mcp/test/drift.test.ts`. A unit (a step, a suite in one engine, one element's group of `props` and `site-components`) whose inputs are those of a recorded pass is skipped, `cached <unit> (passed <date>)`, and the last line counts both, `PREFLIGHT OK (<n> run, <m> cached)`: `--affected` lists what would run and why (the path from the changed file to the unit), `--no-cache` runs everything, `--status` prints the results and the tree they were taken at. CI's suite jobs keep their passes on the branch `preflight-results` (`tools/preflight-results.ts`, `--no-check`): a suite any CI run passed with the same inputs is not run again, by a pull request or by main after the merge; the check job runs every step. The browser suites draw with CI's fonts on Linux when DejaVu Sans is installed (`tools/ci-fonts.conf`) |
| `bun run registry` | writes `tools/registry.json`, the test registry (also a step of `bun run build`): every file in its package, area and module, what it imports, reads and loads, what the build makes from what, and every unit of the preflight with what it covers. Generated by `tools/registry.ts` from the code and `tools/registry.config.ts` (areas, build outputs, what cannot be derived); a file no area takes fails it. `tools/preflight-cache.ts` hashes units by it. `bun tools/registry.ts --usage` prints which real app uses which element and how (tag, CSS class, import: the site without its demo catalog, the examples, the templates, and the Fyrqo site and starter when their checkouts are beside this one), the imports of names that moved in 0.7, and the elements no app uses |
| `bun run check` | everything above, in order. Needs several GB of memory: on a small machine run the suites one at a time (`bun test tests/<suite>.test.ts`); CI (`.github/workflows/ci.yml`) runs them all on every push |
| `bun run dev` | docs site dev server |
| `cd apps/site && bun run build && bun run preview` | production preview with Fyrqo’s response headers, compression and port fallback. Use `bun run preview --port 4173 --strict-port` for a fixed port |
| `bun run pack` | compiled packages in `.publish/`, tarballs for npm (see `docs/RELEASING.md`) |
| `bun tools/test-apps.ts [app…]` | fresh apps from each framework's own starter in `testing/` (git-ignored): init, add, doctor, production build, Chrome test. Not part of `check` (network, ~1 GB per app); run before a release |

When a component API changes: edit `packages/elements/src`, then `bun run build` (manifest + wrappers regenerate),
update its demo in `packages/elements/src/catalog.ts`. Intentional visual changes: `bun run test:update-screenshots`.

## Tree-shaking architecture (keep it intact)
- One element (or parent + children) per file in `packages/elements/src/components/<name>.ts`; it calls
  `defineElement(tag, Class)` at the bottom, so importing `@prismora/elements/<name>` registers exactly that element.
- Component CSS lives in `packages/elements/css/src/components/<name>.css`, one file per component. Add the name to `ORDER` in
  `tools/build-css.ts` (the build fails otherwise); it generates `packages/elements/src/styles/<name>.ts` for shadow roots.
  Elements import only the stylesheets they render (`foundation` comes from `PmElement`).
- Light-DOM elements pass their CSS to `defineElement(tag, Class, [css])` so it is adopted by the document on first use,
  and by the shadow root of an application's element that they are put in. An element that draws only in its own shadow
  root needs none of that: `defineShadow` leaves it out of the bundle.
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
- Layer order: `@layer pm.reset, pm.base, pm.themes, pm.prose, pm.recipes, pm.components, pm.utilities;`
- Read only tokens that exist: a misspelt `var(--pm-…)` silently falls back. `packages/elements/test/contract.test.ts` fails on a theme-wide token (`--pm-color-*`, `-space-*`, `-radius-*`, `-font-*`, `-duration-*`, `-ease-*`, `-elevation-*`) that nothing defines.
- Use `:where()` to keep specificity flat; no BEM; no `*` global resets; logical properties.
- Generate palettes in JS (`@prismora/elements/color`). Do **not** derive tints with CSS relative-color lightness;
  runtime tints use `color-mix(in oklab, …)` — never `in oklch` when mixing with white/black/gray.
- Contrast: text ≥ 4.5:1, UI boundaries/state indicators ≥ 3:1. Provide `@media (forced-colors: active)` fallbacks.
- A popup (`popover`, `<dialog>`) is in the top layer: a percentage width there is of the screen, not of the
  field. `attachBelow()` gives a popup the width of its field as a minimum; size the rest by content
  (`fit-content`). `tests/props.test.ts` opens every element on a desktop and fails on one as wide as the screen.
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
  `data-nav` and sets `presentation` on its `pm-nav`; all layout is CSS in `packages/elements/css/src/components/app.css`
  keyed on those attributes, with class-only fallbacks for pages without the element. `<pm-app-bar>` is the bar.
  Any change to the shell must keep `tests/app.test.ts` green (phone, tablet, desktop × web, native, plus axe).
- Source comments in `packages/elements/css/src` are stripped from the build (`stripComments` in `tools/build-css.ts`): write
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

## Foundation (each rule names the check that enforces it)
A rule with no check is a bug: add the check, or the rule does not hold.
- **One parameter spec.** Every tunable number is one entry of `PARAMS` in `packages/elements/src/theme/params.ts`
  (token, group, range, step, unit, default); labels and descriptions are in `theme/controls.ts`, keyed by its ids so a
  missing one is a type error. The CSS defaults, the tuning panel, `ThemeController.tune()`'s types, `ThemeConfig`, the
  docs table and export read it. No `Record<string, string>` for theme data. Checks: `test/theme/controls.test.ts`
  (every parameter is read by the CSS with its default, and the theme reads nothing tunable that is not one),
  `tests/style-controls.test.ts` (each parameter changes what is drawn), `test/theme.types.ts` in `bun run typecheck`
  (a misspelt token, component or attribute value is an error).
- **Typed per element.** `ThemeConfig['components']` comes from each element's attributes (`tools/manifest.ts` writes
  `src/theme/component-defaults.ts`). Check: `test/theme.types.ts`.
- **Recipes instead of copies.** What many elements share is written once in `css/src/recipes.css` (layer
  `pm.recipes`) with the list of what joins it; an element joins by its class in that list, never by copying the
  declarations. `tools/build-css.ts` gives each element sheet only the recipe parts for its own classes, and fails on a
  part that no sheet has every class of. Check: `test/css/ratchet.test.ts` (the focus ring is declared only in
  `recipes.css`).
- **One answer per role.** How a part answers the mouse and a press, and how it looks when it is chosen, off or only to
  be read, is the last block of `recipes.css`: fields and boxes by their line, quiet parts by a grey fill, words by
  their colour, small marks by growing. A new part joins one of its lists; a sheet writes no look for `:hover`, and what
  is off keeps its pointer events (the cursor says that it is off). Checks: `test/css/ratchet.test.ts` (the exceptions,
  each with its reason) and `tests/consistency.test.ts` (a real mouse over every part of every demo).
  `tests/states*.test.ts` measure every part in every state by what it is, not by its name: a new element is in them with
  its demo, and what is meant to differ is in `MEANT` of `tests/states.ts` with its reason.
- **What ships of an element's CSS.** Its sheets in `src/styles` leave the order of the layers to the foundation
  (first in every shadow root) and to `styles/layers` (first of what `register.ts` adopts into the document); the
  transition sheets join an element's styles through `src/transition-sheet.ts`; and its own `css\`…\`` carries no comments (they ship as text: write them above, as `//`). Checks:
  `test/css/layer-order.test.ts`, `test/css/inline-css.test.ts`, `tests/treeshake.test.ts`. No `import()` of the
  library's own modules to defer a part: a bundler that preloads dynamic imports (Bun) writes a table of chunks into
  every app entry that reaches one, and an app that counts every file it emits pays more than the split saves.
- **Joined recipes for corners, shadows, transitions, cursors, control heights and font sizes.** The
  `@layer pm.components` block of `recipes.css` lists, per value, the element rules that take it
  (`:where(.pm-a, .pm-b)[data-open] { box-shadow: … }` is `:where(.pm-a)[data-open]` and `:where(.pm-b)[data-open]`);
  the element sheets do not write it, and `tools/css-joined.ts` writes it at the start of each listed rule when the
  build reads the sheet, so cascade and size are unchanged. An item that names no element rule, or more than one, fails
  the build. Write such a value in an element sheet only for a reason the test knows (its own value, order with a
  shorthand, after a nested rule, the first of a rule that has nothing else, a selector list, a shared selector, a comment with the
  reason, an opt-in sheet). Check: `test/css/recipes.test.ts` (nothing joinable is written outside `recipes.css`; the
  counts per sheet, property and reason in `recipe-allowlist.json` only fall).
- **Token math lives in the document.** Shadow sheets read `var(--pm-…)` and never declare a parameter or a token
  worked out from one (custom properties inherit into shadow roots). Check: `test/budget/sheets.test.ts`.
- **Common props.** `size` is a run of xs, sm, md, lg, xl; `variant` is the button's looks or a named layout;
  `tone`, `surface`, `radius`, `density` and `motion` have the same values on every element that draws; a form
  control has `label`, `hint`, `error` (its invalid state), `disabled` and `readonly`; `transition` has the same
  choices everywhere. Check: `test/common-props.test.ts` (each exception is listed with its reason).
- **No raw values except the allowlist.** A corner is a role token (`--pm-radius-surface|control|chip|pill|full`) or an
  allowed value with its reason; a transition takes its times from the duration tokens; an animation is a loop with its
  period, scroll-driven, or from the motion vocabulary. Check: `test/css/ratchet.test.ts`.
- **One look, the theme's.** Corners take a role (surface, control, chip; a circle or a 1–2 px hairline aside) and an
  inner corner is `calc(outer - inset)`; borders take `--pm-border-width` or `--pm-border-width-strong`; type sizes,
  heights, padding and gaps take tokens; focus rings, shadows and motion take tokens, and a loop's speed is named
  (`--pm-loop-*`). Each exception is in the allowlist with its reason. Check: `test/css/theme-conformance.test.ts`.
- **A theme default is the attribute.** A default set in the theme (`components`) draws exactly as the same attribute:
  the element reflects the value it uses to `data-<prop>` on its host (`static themed`). Check:
  `tests/theme-follow.test.ts`.
- **Where you are has one mark.** Current and selected items take `--pm-current-*` (the theme's `currentMark`: track,
  bar, soft, pill), one mark per element. Checks: `test/css/theme-conformance.test.ts` (every `aria-current` rule
  reads `--pm-current-`), `tests/theme-follow.test.ts` (one mark per style and element).
- **No cut or square shadows.** What casts a shadow has the theme's corners. A box that clips or scrolls and draws no frame
  keeps `--pm-sf-room` (a container's shadow) or `--pm-sf-raise-reach` (a raised piece's) inside its edges and gives it
  back outside. Check: `tests/shadows.test.ts` (every element and surface, at rest, under the mouse and pressed).
- **No cut rings, one ring per way of moving.** A box that clips or scrolls keeps `--pm-ring-room` inside its edges.
  What fills its box has the ring inside it, and a box whose sticky parts would cover its ring has it drawn by the frame
  around it (`recipes.css`). Check: `tests/edges.test.ts` (from a picture: one ring, and all four sides of it).
  What only a script focuses (`tabindex="-1"`, not a control) shows the ring after the keyboard and not after a
  pointer (`data-pm-input` on `<html>`). Check: `tests/theme-follow.test.ts`.
- **A page is worked out once.** An element does not ask for a computed style, a size or a place while it connects or
  updates: a browser styles and lays out the page for each such question. It hands the question to `src/look.ts`
  (`afterTask` for a style, `beforePaint` for a place), where all elements look before the first one writes. What it
  knows from its children goes in `willUpdate`, so it draws once when it starts. A rule with `:defined` names the
  children it is for, never `*` or a tag every page has. Check: `tests/page-work.test.ts`.
- **Fits a phone.** At 320, 360, 390 and 768 px nothing sticks out, wide content scrolls in its own box, and a control
  is 44 px each way on a coarse pointer (a link in a line of text aside). Check: `tests/overflow.test.ts`.
- **Counts only fall.** Raw lengths per component file (`test/css/raw-lengths.json`), transitions written out by hand
  (`HAND_TRANSITIONS`), each element sheet's size (`test/budget/sheets.json`) and the bundle budgets
  (`tests/treeshake.test.ts`, `tests/budget.test.ts`) are recorded: a higher number fails, a lower one must be
  written down. Never raise one to make a change pass; make the change smaller. Checks: the same tests, in
  `bun run test` and so in the preflight.
- **Nothing is told to the type checker.** `any`, casts, `!`, suppressed errors, guards that check nothing and `JSON.parse`
  taken as a type are counted per area from the syntax tree, generated files too (`tools/types.test.ts`), and so are
  files over 800 lines, functions over 120 and repeated blocks (`tools/maintainability.test.ts`). These counts only
  fall as well. Write a guard, `instanceof`, a typed query, `satisfies` or a `Map` instead. `bun tools/type-escapes.ts
  <area>` and `bun tools/maintainability.ts` list each place. An area without `any` and `!` is held there by Biome
  too (`noExplicitAny`, `noNonNullAssertion` in `biome.json`): add an area to that list when its count is 0.
- **Strict types for apps.** The package ships its TypeScript, so an app checks it with the app's settings:
  `tests/consumer` type-checks every entry with the strictest ones (`exactOptionalPropertyTypes`,
  `noPropertyAccessFromIndexSignature`, `noUnusedLocals`, …) in `bun run typecheck`; `tools/consumer-types.test.ts`
  keeps its list of entries complete.
- **A moved rule stays where it was.** An app may import one per-component sheet (`css/components/<name>.css`). When a
  rule moves to another sheet, the old sheet imports the new one (`MOVED` in `tools/build-css.ts`) until the next
  major. Check: `test/css/sheet-classes.test.ts` (every class each sheet styled at the last release, recorded by
  `tools/sheet-classes.ts`, is still styled at least as fully by the same path).
- **Code brings the sheets of its classes.** An app may load the foundation alone. `tools/build-css.ts` writes which
  sheet has the rules of each class and what each element adds to the page (`src/sheet-classes.ts`); `snippet()`, the
  MCP server, `prismora add` and `prismora doctor` read it, so never list sheets by hand. A rule for the content of
  the page, which a shadow root does not reach, is in a sheet that the element gives to `defineElement`. Checks:
  `packages/mcp/test/page-styles.test.ts` (each class of each template, in each framework), `tests/theme-follow.test.ts`
  (every element) and `tests/templates.test.ts` with `PRISMORA_TEMPLATE` (every template): the foundation and these
  sheets draw the same as all sheets.
- **Every default sheet bundles.** Nothing Bun's CSS bundler or Lightning CSS rejects or warns about may sit on a path an
  app imports by default; what they cannot parse yet goes in an opt-in sheet (`tools/css-sheets.ts`) that no bundle,
  sheet or element imports, and every `@property` is at the top level. Check: `test/css/bundlers.test.ts`.

## Style controls (nothing about a surface is fixed)
Shadows, borders and what each surface is made of are **style controls**: one custom property each, listed once in
`packages/elements/src/theme/controls.ts` (`STYLE_CONTROLS`, `STYLE_COLORS`). The theme builder, the saved preferences
(`ThemeController.tune()`), the generator, the site's Display settings and the docs table all read that list.
- The system never declares a control. The CSS that reads it carries what applies when it is not set:
  `var(--pm-border-width, 1px)`. So a control set in a theme, on a section or by a visitor always wins.
- In component CSS: borders are `var(--pm-border-width, 1px) solid …`, shadows are `--pm-sf-*` tokens
  (never offsets and blurs written by hand: they would not follow the light direction, depth or strength).
- A new tunable value means a new entry in that list, read with a fallback equal to its `default`.
  `packages/elements/test/theme/controls.test.ts` fails when the list and the CSS disagree, and `tests/style-controls.test.ts`
  checks in a real browser that every control changes what is drawn.
- A custom property is worked out on the element that declares it, so everything built from the controls (the shadow
  numbers, the elevations, the `--pm-sf-*` tokens) is declared again on `[data-surface]` and on each named theme.

## Surface contract (every component follows every surface)
A surface is one set of tokens, `--pm-sf-*`, named for what is painted: the page, a container, a bar or side panel
(region), a layer above the page (float), a field (control), a recessed track (well), a raised piece, a quiet fill,
a hover fill, an opaque fill for sticky parts. The list with one line per token is `SURFACE_TOKENS` in
`packages/elements/src/theme/surfaces.ts`; `Record<Surface, Record<SurfaceToken, string>>` makes every surface define all.
- **A component never paints a neutral background or a shadow itself.** No `--pm-color-bg-canvas|surface|raised|
  subtle|muted|hover|active` and no `--pm-elevation-*` in `packages/elements/css/src` or in a component's own CSS: pick the
  role. That is what keeps a table, a sidebar or a menu from looking the same on glass and on neumorphic.
  Tone fills (`--pm-tone-*`), text, icons and chart ink are not surfaces and stay as they are.
- Something that really is the same on every surface says why on the same line:
  `/* surface: fixed, <reason> */` (a tooltip is the inverse colour everywhere).
- No rule for one surface (`[data-surface="glass"] .pm-x`) in a component: if a surface needs something different,
  it is a token of the contract.
- A recessed track is `--pm-sf-well` **with** `--pm-sf-well-shadow` (on neumorphic the well is the page colour and
  on outline it is transparent: the shadow is the track). A fill that is not a track (a chip, a count, a chat
  bubble) is `--pm-sf-neutral`.
- A shadow token that can be `none` is never one of several in a `box-shadow` list: the whole declaration would be
  invalid on that surface. `--pm-sf-raise` is never `none` for that reason.
- What is sticky paints `--pm-sf-opaque` under its fill, so rows do not show through on outline and glass.
- A named theme inside a surface is drawn in that surface with its own colours, unless the theme names a surface.
- Checked without looking: `packages/elements/test/theme/surface-contract.test.ts` (the stylesheets and each rule above) and
  `tests/surfaces.test.ts` (every component and every template in a browser, the app shell on all five surfaces,
  text contrast on neumorphic and outline).

## Every attribute works (and stays working)
`tests/props.test.ts` sets every attribute the manifest lists, on the component's own demo, in a browser: the
property of the same name holds the value, no value throws or logs, the property draws what the attribute drew,
removing it puts the element back, and it changes something that can be seen (style, markup, what a native control
holds, or validity; tried again opened, emptied, filled, on a phone and in native mode).
- A new attribute must show in the demo (`packages/elements/src/catalog.ts`), or be listed in
  `tests/props-unseen.ts` with the reason a picture cannot show it. Entries that stop being true fail.
- Every attribute in that list has a check of what it does in `tests/props-behaviour.test.ts`, keyed
  `'pm-tag.attribute'`: it adds markup to the component's preview page, does what a person would (a key, a click,
  typing, a server answer through `api()`, the next visit through `localStorage`), and looks at the result, with and
  without the attribute. An unseen attribute without a check fails that suite, and so does a check for an attribute
  the list no longer has. One that another suite already tests goes in `ELSEWHERE` there, with the test's title.
- An attribute that only means something with another one says so in `NEEDS` there (`selected` of a tag needs
  `selectable`).
- A removed attribute puts the property back to its initial value (`PmElement.attributeChangedCallback`): never
  expect `null`. Text that reaches `Intl` goes through `localeOf` / `elementLocale` (`src/locale.ts`).
- An element that is not built on Lit declares its attributes once, in a map that gives it typed properties:
  `attributeProperties(Class, ATTRS)` with `export interface Class extends AttributeProps<typeof ATTRS> {}`
  (`src/attribute-properties.ts`). `mobile` is `INHERITED` there and `inheritedBoolean` on a Lit property.

## Events and types (declared once, checked at build time)
- Every element module exports the events it fires with the type of each `detail`, and passes the map to its base:
  `export interface PmRatingEvents { 'pm-change': { value: number } }` and
  `class PmRating extends PmElement<PmRatingEvents>`. `this.emit()` only takes names and details of the map.
  A form control's map `extends PmFormControlEvents`; `'pm-input': never` in it says the control does not fire
  what the base documents (a date is chosen, not typed), and then no wrapper offers that event or binds a model to it.
- `@fires` in the class comment says what the event means; the map types it. `bun run manifest` fails when a name
  is in one and not in the other, and writes the detail type into `components.json` (docs, MCP, wrappers).
- An event is a report, sent after the change, or a question, sent before it. Only a question is cancelable:
  `if (!this.emit('pm-close', detail, { cancelable: true })) return;`, and its `@fires` text says that it can be
  cancelled (`packages/elements/test/docs.test.ts` compares the two).
- Wrappers never copy a type: handlers are `CustomEvent<EventDetail<PmRating, 'pm-change'>>`, data props are
  `NonNullable<PmTour['steps']>`, so a change in the element is a type error in an app, not a surprise at run time.
- Each module ends with `declare global { interface HTMLElementTagNameMap { 'pm-rating': PmRating } }`
  (`packages/elements/test/docs.test.ts` checks it): `querySelector('pm-rating')` is typed.
- A data type an element exports must also be exported from `src/index.ts` (the manifest step fails otherwise); the
  wrappers re-export all of them.
- Wrappers write text, numbers and booleans as the element's attribute (`icon-start`, `hide-label`) and lists,
  objects and functions as properties, so server-rendered HTML is right before any script runs
  (`packages/elements/test/vue/ssr.test.ts`, `packages/elements/test/svelte/ssr.test.ts`, `tests/react-wrapper.test.ts`,
  `tests/wrappers.test.ts`). Svelte lowercases every name it spreads on an element and writes a boolean's
  `false` as text, so its wrappers send each boolean and each prop with more than one word through `split`
  (`packages/elements/src/svelte/props.ts`, generated): never spread `rest` on the element directly.
- The handler of a wrapper hears the events of its own element (`src/own.ts`): all `pm-*` events bubble. When a part fires an
  event that its element documents (`pm-select` of a submenu), name it there, or no wrapper passes it on.
- After a form reset a control calls what its wrapper left on it (`defineShadow` in `register.ts`, `form-reset.ts`), before
  `form.reset()` returns. `tests/wrappers.test.ts` and `tests/react-wrapper.test.ts` reset a form with every control
  in each framework: a new control goes into `CONTROLS` of `packages/elements/test/forms/controls.ts`, and a new
  property that a person's entry changes into `ENTERED` of `form-reset.ts` (the tests fail without them).

## One fact, one place
A list or a number that two files must agree on is derived, not retyped: the type comes from the list
(`export const SURFACES = [...] as const; type Surface = (typeof SURFACES)[number]`), and sites, the CLI and the MCP
server import the list. Where deriving is not possible (prose in READMEs, CI matrices, hand-written registries),
`packages/mcp/test/drift.test.ts` compares the copies and names the file to edit. `packages/mcp/test/prose.test.ts`
reads the sentences: names, attributes, defaults, ranges and versions that the docs and the comments state.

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
- A form control's `disabled` is the author's. The browser's answer (`formDisabledCallback`: its own attribute or a
  disabled `<fieldset>`) is kept beside it, never copied into it; the control draws and acts on `this.off`
  (`disabled` or the form's), never on `this.disabled`. `tests/workflows.test.ts` turns a fieldset off and on
  around every form-associated tag of the manifest; a new one is added to its `FORM_CONTROLS`.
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
- Regions are shown and stay regions (`packages/elements/test/docs.test.ts`): every named slot an element documents
  is filled in the demo on its page (a child-only element's in its parent's demo; on a later instance when the slot
  replaces an attribute, because `tests/props.test.ts` tries attributes on the first one), or listed in
  `SLOTS_NOT_SHOWN` there with the reason; a named slot in a template is documented with `@slot`. The box around a
  slot that may be empty starts `hidden` and shows with `showFilled` (`src/slot.ts`), so an unused region leaves no
  gap. In a card, a dialog, a drawer and a popover the body is the part that scrolls (`.pm-card-body`,
  `.pm-dialog-body`, `.pm-popover-body`); header and footer keep their place.
- The docs cover what the packages offer (`packages/mcp/test/docs-coverage.test.ts`, read from the sources): every
  `exports` path of a published package is named in a README or on the site (or in `NOT_FOR_APPS` there, with who
  imports it), every command and option of `prismora --help` is in `/docs/cli` and no other, the
  helpers list of `/components/utilities` matches `packages/elements/src/utils`, and every release with a Migration
  note has its section in the upgrade guide. A sample works as printed: `tools/check-samples.ts` (in `bun run typecheck`) compiles its
  scripts and validates its markup, `tests/basics.test.ts` draws it, and in `apps/site/test/docs-samples.test.ts` the
  sheet of each class it shows is named on the page, and its icons are registered there.
- Every site page, desktop and phone (`tests/site-crawl.test.ts`): no script errors, no broken links or anchors,
  no leaked `undefined`/`[object Object]`/raw Markdown, one h1, unique ids, no sideways scrolling on phones.
- Templates are tested like an app (`tests/templates.test.ts`, against the built site): none is wider than the
  screen at 320, 820, 1280 and 1920 px, an app page highlights its own navigation item, each declared state shows,
  and for a template with a behaviour module every control is clicked and its effect asserted. Add such a block
  when you add a behaviour module. `tools/check-templates.ts` (in `bun run typecheck`) compiles the generated React
  and Solid pages strictly; the Svelte and Angular ones pass `svelte-check` and `ngc` before their suite builds them
  (`tests/template-app.ts`).
- Rules that every template keeps (`tests/template-rules.test.ts`, on a page whose requests the suite can refuse): what
  would ask a server is a function in `data.ts` that gives a promise, so an app replaces it in one place, and it runs
  through `request()` (`utils/request`): the button turns and works again however it ends, and a failure is said in
  the page. A form has `method="post"`. A day that a page writes down is the reader's own (`localDay` in
  `utils/format`).
- How they lie (`tests/template-layout.test.ts`, nine widths from 360 to 1600 px): no row of a `.pm-bento` less than
  70 % full, no text printed over another or cut where no press opens the rest, in every state on the smallest phone.
- After every press (`tests/template-presses.test.ts` presses everything on every page, on a desktop and on a phone, and
  what that opens): the focus is still on the page (`keepFocus` in `utils/dom`), and nothing is cut or printed over.
- Templates that link to each other tell one story (`packages/elements/test/sample-data.test.ts`): an order, an invoice,
  a plan or a total has the same numbers on every page.
- A wrapper of React imports its element. A heavy one (`HEAVY` in `tools/codegen-wrappers.ts`) comes after the first render,
  and a server defines none, so props must not depend on the element being defined: text, numbers and `true` go out as the
  element's attributes, objects and `false` as properties after definition (`createComponent` in `tools/wrapper-helpers.ts`;
  `tests/react-wrapper.test.ts` renders before and after it). What only a field or a heavy element needs is in files of its
  own (`react/field.ts`, `react/later.ts`): a page with one button does not load it. When a test app only checks
  "registered and styled", it does not catch a lost prop: assert what the user sees.
- An element with a height of its own holds it before its script runs, from its own attributes: its rule is in
  `packages/elements/css/src/held.css`, that of the app shell at the end of `components/app.css`. `tests/basics.test.ts`
  compares every demo before and after its script, in its sizes, two densities, on a phone and with long texts, and the
  shell with each navigation; `tests/layout-shift.test.ts` measures what jumps on every template. What a sheet hides
  until then is hidden where `scripting: enabled`, so a page without a script keeps it.

## What CI refuses, refused here first
- `bun run preflight` (see Commands) is CI's `check` job on your machine. Run it before a push; add `--browser` (or the
  suites you touched) after a change the browser tests cover, and `--codeql` after a change to source. What passed and
  did not change since is not run again (`--affected` says what will run, `--no-cache` runs all); CI runs everything.
- A new file belongs to an area of `tools/registry.config.ts` (`bun run registry` fails otherwise), and a new suite
  that serves the site, a fixture or a build output names it in a string the registry can read
  (`SITE_BUILD`, `/tests/fixtures/x.html`), or the preflight will not know what it depends on.
- `tools/code-scanning.test.ts` (in `bun run test`) fails on two things the code scanning reports: `text.replace('*', …)`
  with a single mark as the pattern (only the first one is replaced: write `replaceAll`), and `%` on bytes from
  `crypto.getRandomValues` unless the divisor divides 256 (mask the bits instead).
- `tools/waits.test.ts` (in `bun run test`) holds the number of fixed waits in each file of `tests/`. A test reads
  the page when the page is ready, not a fixed time after an action: CI's machines are slower than yours. Before you
  call a browser test done, run its suite once with `--slow` and once in WebKit.
- Playwright's version is written once, in `package.json` (`playwright-core`). CI's Firefox and WebKit jobs run in
  Playwright's own image of the installed version, which the `check` job reads: never write an image tag in a
  workflow. After a bump, `bunx playwright-core install firefox webkit` gets the builds for your machine.

## Resource-safety notes
- `packages/mcp` registers tools through a loosely typed `tool()` alias. Do not switch back to the SDK's generic
  `server.registerTool` typing: its zod-shape inference makes `tsc` use more than 3 GB of RAM and can freeze dev machines.
  Inputs are still validated at runtime by the zod schemas.
- Run heavy checks one at a time (typecheck, site build, browser tests), not in parallel.
