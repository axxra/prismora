# Prismora — framework-agnostic design system (Stage 1: local build)

## Context
The user wants a modern (2026) design system that works in React, SvelteKit, Vue, Solid, Astro and other stacks, installable as a dependency later. It needs motion, a broad component set with per-component style controls, several surface styles (flat, gradient, glass, neumorphic), multiple themes per mode, color palettes generated automatically from one core color, and an API that both people and AI agents can use easily. Stage 1 builds everything locally. Stage 2 (later) handles the repo, CI and npm publishing.

Decisions already made with the user:
- **Name:** Prismora (one light source, your brand color, split into every theme and surface)
- **Architecture:** CSS core + Web Components (Lit) + auto-generated framework wrappers
- **Stage 1 scope:** full foundation, wrappers, AI tooling, and a docs site. Started with 22 core components; now 74 elements (basic table, toaster, combobox, date picker, calendar, time picker, colour picker, range slider, toggle group, sidebar nav, list, sortable, splitter, toolbar, context menu, relative time, data table, command palette, tree, file upload, PIN input, rating, segmented control, number input, breadcrumb, pagination, steps, carousel, tag, stat, timeline, empty state, icon and more), each a separate tree-shakable module
- **Docs/showcase site:** SvelteKit with `adapter-static` (SSG)

Environment: `/home/axxra/Documents/github/theme` is empty and not a git repo. **Bun 1.4.2 is installed; Node and pnpm are not**, so the project uses Bun workspaces and Bun scripts.

Modern Web Guidance (the css, color, design-token-reactivity, styling-web-components and motion guides) set these constraints:
- Use `@layer` and `:where()`, not BEM. Don't use global `*` resets. Use logical properties. Use `@scope` for nested themes.
- Organize tokens in 4 tiers.
- Generate palettes in JS. Don't rely on CSS relative-color lightness changes, because browsers don't gamut-map them yet. Use `color-mix(in oklab)` only for runtime tints.
- Meet WCAG contrast of 4.5:1 for text and 3:1 for UI boundaries. Provide forced-colors fallbacks.
- Theme Web Components through inherited custom properties, `::part` and `:state()`. Don't use `:host-context()`.
- Respect reduced motion per component. Never zero out all animations globally.
- Animate only `transform` and `opacity`. Use `@starting-style` and `allow-discrete` for entry and exit.
- Container style queries became Baseline only in May 2026, so they are progressive enhancement only, with `data-*` attribute fallbacks.

## Brand & icon
- `packages/brand/`: single source of truth in `src/index.ts` (geometry + colours); `bun run build:brand` generates every SVG and copies it to the site and playgrounds; `test/brand.test.ts` fails on drift.
  - **Mark:** a rounded crystal pyramid seen from above, three facets (pink-lavender, violet, blue-cyan) meeting at an off-centre apex, white facet edges, and a gold four-point spark.
  - Variants: full colour, monochrome (`currentColor`), favicon, wordmark, app icon, web manifest.
- Brand colors come from the system's own default seed (violet `oklch(0.62 0.21 285)`), so the brand dogfoods the color engine.

## Monorepo layout (Bun workspaces, TypeScript strict)
```
theme/
  package.json            # workspaces: packages/*, apps/*, playgrounds/*
  AGENTS.md / CLAUDE.md   # browser-support policy + conventions for AI contributors
  packages/
    color/      @prismora/color     OKLCH palette engine (pure TS, zero deps)
    tokens/     @prismora/tokens    DTCG JSON source → CSS vars, TS, JSON, Tailwind v4 @theme
    css/        @prismora/css       layered CSS: reset/base/themes/surfaces/components/utilities
    motion/     @prismora/motion    motion tokens, spring linear() easings, presets, VT + scroll helpers
    theme/      @prismora/theme     defineTheme()/createTheme() runtime, switcher, no-FOUC SSR script
    elements/   @prismora/elements  Lit web components (form-associated), custom-elements.json
    react/ vue/ svelte/ solid/ angular/   generated wrappers + types (from the CEM)
    icons/      @prismora/icons     tree-shakable SVG icon set (CSS-parameterizable)
    cli/        prismora            init / theme generate / add / doctor
    mcp/        @prismora/mcp       MCP server for AI agents
    brand/      logo, icon, favicons
  apps/
    site/       SvelteKit + adapter-static: home, docs, components, theme builder, examples
  playgrounds/  react-vite, vue-vite, solid-vite, astro, sveltekit — integration smoke apps
  tools/        build scripts: token build, wrapper codegen, llms.txt generator
```

## 1. Color engine — `@prismora/color`
- `generatePalette(seed, opts)` produces 12-step scales: steps 1–2 for backgrounds, 3–5 for interactive surfaces, 6–8 for borders, 9–10 for solids, 11–12 for text. It uses OKLCH with lightness curves tuned separately for light and dark, plus chroma easing at the extremes.
- **Gamut mapping in JS** (OKLCH chroma reduction to sRGB/P3). Output is static values with a `@media (color-gamut: p3)` enhancement.
- **Roles from one seed:** accent, neutral (tinted gray using the seed hue at low chroma), and success, warning, danger and info (fixed hues, harmonized toward the seed). Optional harmony modes: analogous, complementary, triadic, or mono.
- **Contrast guardrails:** WCAG 2.x ratio checks plus an APCA readout. Fixed-up "on-solid" text colors are always ≥ 4.5:1. Borders that mark component boundaries are ≥ 3:1.
- Fully unit-tested with `bun test`, including contrast assertions for every generated theme.

## 2. Tokens — `@prismora/tokens` (4 tiers, prefix `--pm-`)
1. **Primitives:** `--pm-violet-9`, `--pm-space-4`, `--pm-radius-3`, `--pm-font-sans`, `--pm-duration-2`
2. **Semantic:** `--pm-color-accent-solid`, `--pm-color-fg-muted`, `--pm-color-bg-canvas`, `--pm-font-body`
3. **UI:** `--pm-surface-bg`, `--pm-surface-border`, `--pm-ring`, `--pm-elevation-2`, `--pm-control-height-md`
4. **Component:** `--pm-button-bg`, `--pm-dialog-radius`, … (every component documents its tokens)

The source is W3C DTCG JSON. The build emits CSS, `tokens.d.ts`, JSON, and a Tailwind v4 `@theme` preset, so Tailwind users get `bg-accent-solid` and similar classes. Scales cover type (fluid `clamp()`), space, radius (with a `corner-shape: squircle` enhancement), shadows/elevation, z-index layers, breakpoints, and container sizes.

## 3. Theming & modes — `@prismora/theme`
```ts
defineTheme({
  name: 'aurora',
  seed: '#7c5cff',
  modes: {
    light: { seed: '#7c5cff' },
    dark:  { seed: '#9d85ff', neutralChroma: 0.02 },
    midnight: { extends: 'dark', seed: '#4fd1c5' },  // custom extra modes
    'high-contrast': { contrast: 'more' },
  },
  surface: 'glass',          // default surface style
  radius: 'rounded', density: 'comfortable', motion: 'full',
  typography: { sans: 'Inter Variable', scale: 1.25 },
  components: { button: { variant: 'soft' }, card: { surface: 'neumorphic' } },
})
```
- Can run at **build time** (emits a static CSS file, no runtime cost) or at **runtime** with `createTheme()`, which drives the live playground and user-chosen brand colors.
- Mode selection: `color-scheme` + `light-dark()` for the base light/dark pair. `[data-theme="midnight"]` selects extra named themes. `@scope` handles nested themes (for example, a dark card inside a light page).
- Theme switcher utility: system/light/dark/custom choice, saved to localStorage, cross-tab sync, and a blocking inline `<head>` script so pages never flash the wrong theme. Switching themes uses a view-transition circular-reveal animation (reduced-motion aware).
- Global knobs set as attributes on any ancestor (attribute fallback, with container style queries as progressive enhancement): `data-surface`, `data-density` (compact/comfortable/spacious), `data-radius` (none/sharp/rounded/pill), `data-motion` (none/reduced/full), `data-contrast`.

## 4. Surface styles — `@prismora/css` surfaces layer
Each style is a set of UI-tier tokens, so every component supports every style automatically and can override it individually (`surface="glass"` on one component):
- **flat**: solid fills with hairline borders
- **outline**: transparent fill with strong borders
- **gradient**: OKLCH-interpolated mesh/linear gradients (`in oklch` with hue interpolation), animated border sheen via `@property`
- **glass**: `backdrop-filter` blur/saturate, translucent tint, specular edge highlight, and noise texture. Under `prefers-reduced-transparency` or when unsupported it falls back to an opaque surface. A contrast-safe scrim guarantees text contrast.
- **neumorphic**: dual light/dark shadows derived from the surface color. A 3:1 border is always present so the component boundary meets WCAG.
- **forced-colors**: each style maps to system colors (`Canvas`, `ButtonText`, …).

CSS layer order: `@layer pm.reset, pm.base, pm.tokens, pm.themes, pm.surfaces, pm.components, pm.utilities;`. Consumers' own unlayered CSS always wins, with no `!important` wars.

## 5. Motion — `@prismora/motion`
- Tokens: durations (instant → slow), easings (standard, emphasized, and spring/bounce as CSS `linear()` curves generated from physics params).
- Presets as CSS classes/attributes and a JS API: fade, scale, slide, blur-in, morph, stagger (`sibling-index()` with fallback), and collapse (`interpolate-size: allow-keywords` with fallback).
- Entry/exit for dialogs, popovers and toasts via `@starting-style`, `overlay` and `allow-discrete`.
- Helpers: same-document and cross-document view transitions, and scroll-driven reveal/parallax (`animation-timeline: view()`) as progressive enhancement.
- Motion levels via `data-motion`. Every animation follows the per-rule `prefers-reduced-motion` pattern, and the final state is always preserved.

## 6. Components — `@prismora/elements` (Lit, light-DOM-friendly where possible)
Stage 1 set (22):
- **Actions:** Button, IconButton, ButtonGroup
- **Forms:** Input, Textarea, Select (customizable `<select>` with `appearance: base-select` plus fallback), Checkbox, Radio/RadioGroup, Switch, Slider, Field (label, hint and error wiring)
- **Display:** Card, Badge, Avatar, Alert, Progress, Spinner, Skeleton
- **Overlays & navigation:** Dialog (native `<dialog>`), Drawer/Sheet, Popover, Tooltip (popover + anchor positioning with fallback), Menu/Dropdown, Tabs (animated indicator), Accordion (`<details name>`), Toast/Toaster

Uniform control API on every component:
- `variant` (solid, soft, outline, ghost, link)
- `tone` (accent, neutral, success, warning, danger, info)
- `size` (xs to xl)
- `surface`, `radius`, `elevation`, `density`, `motion`

Implementation rules:
- Form controls are form-associated through `ElementInternals` and work in native forms and with SSR.
- States are exposed via `:state()`, high-level `::part`s and documented `--pm-<component>-*` tokens.
- Native platform first: `dialog`, `popover`, `details`, `commandfor`/invokers, and `:has()` keep JavaScript minimal.
- Accessibility per WAI-ARIA APG: keyboard support, focus rings (`:focus-visible`, 3:1), touch targets ≥ 24px, RTL via logical properties.
- Defaults can be set globally in the theme config (the `components:` key) and overridden per instance.

## 7. Framework support
- `custom-elements.json` (Custom Elements Manifest analyzer) is the single source of truth.
- `tools/codegen-wrappers.ts` generates:
  - **React:** typed wrappers with event props, ref forwarding and SSR-safe `'use client'`. React 19 also works with raw tags.
  - **Vue:** `defineCustomElement` types plus `v-model` support.
  - **Svelte 5:** typed component wrappers and `bind:value`.
  - **Solid:** JSX intrinsic typings and `on:` events.
  - **Angular:** standalone directives with ControlValueAccessor.
- **Astro, Qwik, plain HTML, Bun/Vite:** use the CSS and elements directly (documented recipes).
- Plain CSS-only usage is also supported (`<button class="pm-button" data-variant="soft">`) for zero-JS and SSR-only pages.
- `playgrounds/*` build and render the same kitchen-sink page in each framework.

## 8. Built for humans and AI
- **Predictable, enumerable API:** the same props everywhere. No hidden conventions.
- `components.json` / `tokens.json` manifests with every prop, enum, slot, event, token, a11y note and a copy-paste example.
- `llms.txt` + `llms-full.txt` generated from the docs at build time and served by the site.
- `@prismora/mcp` MCP server with these tools: `list_components`, `get_component(name)` (API + examples for the requested framework), `search_tokens`, `generate_theme(seed, opts)` (returns CSS), `validate_markup` (catches wrong props or low contrast), and `scaffold_page(pattern)`.
- `prismora` CLI:
  - `init` detects the framework and wires the CSS, the no-FOUC script and the wrappers.
  - `theme generate --seed`
  - `add <component|pattern>`
  - `doctor` checks setup and contrast.
- `AGENTS.md` snippet that users can drop into their own projects so coding agents use Prismora correctly.
- Page patterns/blocks (auth, dashboard shell, settings, pricing, data table shell, empty states) as copyable examples, so agents can compose full screens.

## 9. Docs & showcase site — `apps/site` (SvelteKit + adapter-static, fully prerendered)
- **Home:** animated prism hero (scroll-driven), live surface switcher, framework logos.
- **Docs:** getting started for each framework, theming, color engine, surfaces, motion, accessibility, AI usage. Written in mdsvex with live examples and framework code tabs.
- **Component pages:** generated from `custom-elements.json` (props table, tokens, parts, states, a11y). Includes a live props playground and copy-code for React/Vue/Svelte/Solid/HTML.
- **Online Theme Generator** (`/generator`): a full section, specified in §10 below.
- **Examples:** dashboard, auth, e-commerce, settings, pricing. Each can switch between all surfaces and themes.
- The site itself dogfoods `@prismora/svelte`. Cross-document view transitions between pages. Pagefind static search.

## 10. Online Theme Generator — `apps/site/src/routes/generator` (first-class product feature)
The generator runs **100% in the browser** on the static site, so it needs no server. It calls the same `@prismora/color` and `@prismora/theme` code the CLI and MCP use, so all three always produce identical output.
- **Inputs:**
  - **Color sources:** a seed color (picker, hex, OKLCH sliders), a "randomize" button with lock toggles, palette extraction from an uploaded image or logo (client-side canvas sampling), and harmony mode.
  - **Per-mode and per-role control:** light, dark and any number of named custom themes (midnight, sepia, high-contrast…). Each can have its own seed or overrides, plus manual pinning of any single scale step.
  - **Style settings:** surface style, radius, density, and motion level with a live preview of the motion presets.
  - **Typography:** font pairing from a curated variable-font list plus a type-scale ratio.
  - **Per-component overrides:** default variant, surface and radius for each component.
- **Live preview:** a realistic canvas showing the dashboard, auth, pricing and settings examples, plus every component. Users can switch mode or surface instantly, compare light and dark side by side, and run a color-blindness simulation (CSS/SVG filters).
- **Contrast report:** a WCAG 2.x and APCA matrix covering every fg/bg pair. Failures get one-click "auto-fix" suggestions.
- **Export:**
  - `prismora.theme.css`
  - `defineTheme()` TypeScript
  - Tailwind v4 `@theme` preset
  - DTCG tokens JSON
  - Figma Variables JSON
  - SCSS/JS variables
  - Each format can be copied or downloaded as a file or a zip.
- **Share & reuse:**
  - **Theme URL:** the whole config is encoded in the URL (compressed), so a link is the theme.
  - **Local storage:** recent themes and saved presets are kept in `localStorage`, and users can browse a curated preset gallery.
  - **Import into a project:** `prismora theme import <url>` in the CLI, or `generate_theme` / `import_theme_url` through the MCP server.
  - **"Copy AI prompt":** a ready-made instruction telling an agent how to apply this theme.
- **Behavior:** works offline (service worker) and preserves state across reloads.

## Browser-support policy (written into AGENTS.md)
- Baseline Widely Available features are used freely.
- Newly Available or limited features are progressive enhancement only, each with a fallback:
  - customizable select
  - anchor positioning
  - container style queries
  - scroll-driven animations
  - `sibling-index()`
  - `corner-shape`
  - `interpolate-size`

## Build order (Stage 1 milestones)
1. **Scaffold:** Bun workspaces, tsconfig, lint/format (Biome), AGENTS.md, brand SVGs/icon.
2. **Color engine + tests.**
3. **Tokens build:** CSS layers, base, themes, surfaces.
4. **Motion package + theme runtime** (switcher, no-FOUC script).
5. **Components:** actions & forms first, then display, then overlays/navigation. Write a CSS-only class API alongside each one.
6. **CEM + wrapper codegen,** then the playground smoke apps for each framework.
7. **SvelteKit site:** home, docs, component pages, examples, and the **online theme generator** (§10).
8. **AI layer:** manifests, llms.txt, MCP server, CLI.
9. **Hardening:** a11y audit, visual regression, performance budget (CSS core < 30 KB gzip; each component lazy and tree-shakable).

**Stage 2 (later, separate plan):** git/GitHub repo, Changesets versioning, CI that builds and tests every playground, npm publish with provenance under `@prismora/*`, docs deploy, and further components (charts theme, rich-text editor, time picker, color picker, resizable panels, virtualised lists).

## Verification
- `bun test`: color engine unit tests. Every generated palette in every mode passes WCAG 4.5:1 for text and 3:1 for UI pairs. Token build snapshot tests.
- Playwright (via `bunx playwright`):
  - component interaction tests: keyboard, focus, form submission
  - axe-core accessibility scans across every theme × surface × mode combination
  - visual snapshots for light/dark/custom themes, the 5 surfaces, forced-colors, and reduced motion/transparency
- `bun run build` succeeds for every package. `tsc --noEmit` passes for all wrappers.
- Each playground (react, vue, solid, astro, sveltekit) builds and renders the kitchen-sink page with working events and two-way binding.
- `apps/site` prerenders to static HTML with no SSR errors. Then `bunx serve build` for a manual walk-through of the home page, docs, theme builder export and examples.
- Generator: Playwright checks that a set seed produces the same CSS as `prismora theme generate --seed`. The share URL must restore an identical state after a round trip, and every export format must parse (CSS through a parser, JSON through the DTCG schema, TS through `tsc`).
- MCP server: run it locally and call `get_component` and `generate_theme` to confirm the outputs match the manifests.
