<p align="center"><img src="packages/brand/mark.svg" width="96" alt="Prismora"></p>

<h1 align="center">Prismora</h1>
<p align="center"><b>One seed. Every theme.</b><br>A framework-agnostic design system: OKLCH theme generation, five surface styles, motion, and accessible web components for every framework.</p>

## Features
- **Themes from one colour.** 12-step OKLCH scales for accent, secondary, neutral and status roles, light, dark and any number of named themes. Contrast is tested (WCAG 2.2 AA; AAA with `contrast: 'more'`).
- **Five surfaces.** Flat, outline, gradient, glass and neumorphic, for every component, globally or per element.
- **106 elements.** Actions (button, copy button, toolbar, ⌘K command palette), forms (input with clear/reveal/counter, combobox with multi-select and create, date picker with month/year views, presets and two-month ranges, calendar, time picker, colour picker with eyedropper, number, PIN/OTP, rating, segmented control, toggle group, range slider, file upload, select, checkbox, switch, radio, slider), data (advanced data table with search, column filters, multi-sort, frozen and resizable columns, header groups, pinned rows, merged cells, grouping, expandable rows, inline editing, totals and CSV export; a light basic table; list, sortable list, tree, stat, timeline, relative time, carousel), display (card, badge, tag, avatar group, alert, progress bar/ring, skeleton, empty state, icon, kbd, divider, splitter), overlays (dialog, drawer, popover, menu, context menu, tooltip, toast with toaster) and navigation (sidebar nav, tabs, accordion, breadcrumb, pagination, steps).
- **Phone and desktop from one markup.** Responsive by default (touch-sized targets, stacked tables, compact pagination, safe areas); add `mobile` to `<html>`, an area or one component for native-style patterns on phones: bottom sheets, swipe to close, a bottom tab bar.
- **Ship only what you import.** Every element, its CSS and every icon are separate modules; bundlers keep only what you use (one button ≈ 11 KB gzip including Lit). Verified by real Vite builds in the test suite.
- **Over 1,100 icons** in 23 categories, plus brand marks. One stroke style (drawn by Lucide), one named export each.
- **Every framework.** Plain CSS + web components, with generated typed wrappers for React 19, Vue, Svelte 5, Solid and Angular. Works in Astro, Next.js, Nuxt, SvelteKit, Qwik and plain HTML; [`examples/`](examples) has a tested reference app for each.
- **Motion.** Spring easings as CSS `linear()`, `@starting-style` entry/exit, scroll-driven reveals, view transitions; reduced-motion aware.
- **Online theme generator.** Runs in the browser; exports CSS, `defineTheme()` TS, Tailwind v4, DTCG tokens, Figma variables, SCSS and JSON; the URL is the theme.
- **Page templates.** Dashboard, orders, inbox, board, settings, auth, pricing, product, checkout, landing, blog, onboarding and booking, previewed on desktop and phone (native or web) and copyable in every framework.
- **Built for AI agents.** `components.json`, `llms.txt`, an MCP server and a CLI that validates generated markup.

## Quick start
```sh
npx @prismora/cli init                   # detects your framework, asks a few questions, wires everything up
npx @prismora/cli add dashboard --write  # start from a page template
```
`init` works for Next.js (App and Pages Router), React Router 7, TanStack Start, React, Preact, Nuxt, Vue, SvelteKit,
Svelte, SolidStart, Solid, Qwik, Astro, Angular, Lit and plain HTML. The most common ones have a complete reference app
in [`examples/`](examples). For scripts and agents, pass the answers as flags
(`npx @prismora/cli init --yes --framework vue --seed "#16a34a" --json`).

### By hand
```sh
npm install @prismora/css @prismora/elements @prismora/theme   # + @prismora/react | vue | svelte | solid | angular
```
```js
import '@prismora/css/foundation.css';   // tokens, theme, base (≈10 KB gzip)
import '@prismora/elements/card';        // import only the elements you use;
import '@prismora/elements/input';       // each brings its own CSS
import '@prismora/elements/button';
```
Prototyping? `import '@prismora/css'` + `import '@prismora/elements/define'` loads everything.
```html
<pm-card heading="Welcome" surface="glass">
  <pm-input label="Email" type="email" required></pm-input>
  <pm-button slot="footer">Continue</pm-button>
</pm-card>
```
Custom theme: `npx @prismora/cli init`, or design one in the generator and `npx @prismora/cli theme import "<link>" -o theme.css`.

AI agents: `claude mcp add prismora -- npx -y @prismora/mcp` (or let `prismora init` write the MCP config).
Having trouble? See [troubleshooting](https://prismora.design/docs/troubleshooting).

## Packages
| Package | |
|---|---|
| `@prismora/css` | Tokens, default theme, surfaces, component CSS (zero JS) |
| `@prismora/elements` | Web components + `components.json` |
| `@prismora/react` · `vue` · `svelte` · `solid` · `angular` | Generated framework wrappers |
| `@prismora/theme` | `defineTheme`, theme compiler, exporters, runtime switcher |
| `@prismora/color` | OKLCH palette engine and contrast tools |
| `@prismora/tokens` · `@prismora/motion` · `@prismora/icons` | Primitives, motion, icons |
| `@prismora/fonts` | 12 self-hosted OFL variable fonts and 8 pairings (`data-font="editorial"`); prose (`.pm-prose`) and text utilities ship in `@prismora/css` |
| `@prismora/cli` (command `prismora`) | Set-up, templates, theme build, `doctor`, `update` |
| `@prismora/mcp` | MCP server for AI agents |

## Development
Requires [Bun](https://bun.sh) and Chrome (for browser tests).
```sh
bun install
bun run dev      # docs site + generator at http://localhost:5173
bun run check    # build, typecheck, unit + browser tests (a11y, visual, frameworks, budgets)
```
See [AGENTS.md](AGENTS.md) for conventions.

## Licence

[MIT](LICENSE). Icons are drawn by Lucide (ISC), brand marks come from Simple Icons (CC0) and fonts are under the SIL
Open Font License: see [NOTICE.md](NOTICE.md).
