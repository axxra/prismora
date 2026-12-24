<p align="center"><img src="packages/brand/mark.svg" width="96" alt="Prismora"></p>

<h1 align="center">Prismora</h1>
<p align="center"><b>One seed. Every theme.</b><br>A framework-agnostic design system: OKLCH theme generation, five surface styles, motion, and accessible web components for every framework.</p>
<p align="center"><b>Beta:</b> before 1.0, public APIs may change in a minor release; each change is in the <a href="CHANGELOG.md">changelog</a> with how to migrate (<a href="https://www.prismora.design/docs/versioning">versioning</a>).</p>

<p align="center">
  <a href="https://www.prismora.design"><b>www.prismora.design</b></a> ·
  <a href="https://www.prismora.design/docs">Docs</a> ·
  <a href="https://www.prismora.design/components">Components</a> ·
  <a href="https://www.prismora.design/examples">Templates</a> ·
  <a href="https://www.prismora.design/generator">Theme generator</a>
</p>
<p align="center">
  <a href="https://www.npmjs.com/package/@prismora/elements"><img src="https://img.shields.io/npm/v/@prismora/elements?label=npm&color=7c5cff" alt="npm version"></a>
  <a href="https://github.com/axxra/prismora/actions/workflows/ci.yml"><img src="https://github.com/axxra/prismora/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
  <a href="LICENSE"><img src="https://img.shields.io/badge/licence-MIT-blue" alt="MIT licence"></a>
  <a href="https://scorecard.dev/viewer/?uri=github.com/axxra/prismora"><img src="https://api.scorecard.dev/projects/github.com/axxra/prismora/badge" alt="OpenSSF Scorecard"></a>
</p>

## Features
- **Themes from one colour.** 12-step OKLCH scales for accent, secondary, neutral and status roles, light, dark and any number of named themes. Contrast is tested (WCAG 2.2 AA; AAA with `contrast: 'more'`).
- **Five surfaces, nothing fixed.** Flat, outline, gradient, glass and neumorphic, for every component, globally or per element. Light direction, shadow depth, softness, strength and colour, border width, blur, gradient and curve are all controls: set them in the theme, on any section, or let your users choose.
- **130 elements.** App shell (`pm-app`, app bar, sidebar, rail and tab-bar navigation), actions (button, copy button, toolbar, ⌘K command palette, theme switch, display settings), forms (input with clear/reveal/counter, combobox with multi-select and create, date picker with month/year views, presets and two-month ranges, calendar, time picker, colour picker with eyedropper, number, PIN/OTP, rating, segmented control, toggle group, range slider, file upload, select, checkbox, switch, radio, slider, a rich-text editor and a block editor for articles with a slash menu, drag-to-reorder blocks, images, videos, tables and Markdown output), data (advanced data table with search, column filters, multi-sort, frozen and resizable columns, header groups, pinned rows, merged cells, grouping, expandable rows, inline editing, totals and CSV export; a light basic table; list, sortable list, tree, stat, timeline, relative time, carousel), display (card, badge, tag, avatar group, alert, progress bar/ring, skeleton, empty state, icon, kbd, divider, splitter, zoom and pan), overlays (dialog, drawer, popover, menu, context menu, tooltip, toast with toaster) and navigation (sidebar nav with a filter field, tabs, accordion, breadcrumb, pagination, steps, on-this-page contents that follow the reading).
- **Phone and desktop from one markup.** Responsive by default (touch-sized targets, stacked tables, compact pagination, safe areas); add `mobile` to `<html>`, an area or one component for native-style patterns on phones: bottom sheets, swipe to close, a bottom tab bar.
- **Server rendering.** Keep essential content in the initial HTML. Applications using Lit SSR can opt into [declarative shadow DOM](https://www.prismora.design/docs/ssr#declarative-shadow-dom) for selected elements. Use `SSR.shadow` from `@prismora/elements/ssr` to check support.
- **Design handoff.** [Build a Figma variables collection](docs/figma.md) for a custom theme or import the light and dark token files attached to the release.
- **Ship only what you import.** Every element, its CSS and every icon are separate modules; bundlers keep only what you use (one button ≈ 14 KB gzip including Lit). Native controls such as menus and popovers can load without the Lit template renderer. The size tests build real Vite entries.
- **Over 1,100 icons** in 23 categories, plus 3,263 brand marks. One stroke style (drawn by Lucide), one named export each.
- **Every framework.** Plain CSS + web components, with generated typed wrappers for React 18.2+, Vue 3.3+, Svelte 5.25.6+, Solid 1.8+ (and Solid 2) and Angular 20+, each tested on its oldest release and on the newest one every day ([supported versions](https://www.prismora.design/docs/frameworks#supported-versions)). Works in [Fyrqo](https://www.fyrqo.com), Astro, Next.js, Nuxt, SvelteKit and plain HTML; [`examples/`](examples) has a tested reference app for each. It works in Qwik, too, where a component [listens for `pm-*` events on the element](https://www.prismora.design/docs/frameworks#astro-qwik-lit-plain-html-bun).
- **Motion.** Spring easings as CSS `linear()`, `@starting-style` entry/exit, scroll-driven reveals, view transitions; reduced-motion aware.
- **Online theme generator.** Runs in the browser; exports CSS, `defineTheme()` TS, Tailwind v4, DTCG tokens, Figma variables, SCSS and JSON; the URL is the theme.
- **58 page templates you can ship.** App pages (dashboard, analytics, orders, customer, inbox, chat, assistant, board, team, billing, settings, calendar, files, audit log, API keys, integrations, tickets, reports), account, store, marketing, content, phone-first screens and flows. Each comes with typed sample data and one framework-neutral behaviour file, so every control works in React, Vue, Svelte, Solid, Angular and plain HTML; with loading, empty and error states, and designed phone layouts. `npx @prismora/cli add orders --write`.
- **AI answers as interface.** `<pm-ai-response>` draws what the model in your product writes as stats, tables, charts, steps and forms instead of plain text: a typed catalogue, the system prompt for it (`uiPrompt()`), and a renderer that is safe while the answer streams. [Guide](https://www.prismora.design/docs/ai-responses).
- **Built for AI agents.** `components.json`, `llms.txt`, an MCP server and a CLI that validates generated markup.

## Quick start
```sh
npx @prismora/cli init                   # detects your framework, asks a few questions, wires everything up
npx @prismora/cli add dashboard --write  # start from a page template
```
`init` works for Fyrqo, Next.js (App and Pages Router), React Router 7, TanStack Start, React, Preact, Nuxt, Vue, SvelteKit,
Svelte, SolidStart, Solid, Qwik, Astro, Angular, Lit and plain HTML. The most common ones have a complete reference app
in [`examples/`](examples). For scripts and agents, pass the answers as flags
(`npx @prismora/cli init --yes --framework vue --seed "#16a34a" --json`).

### By hand
```sh
npm install @prismora/elements   # one package: elements, CSS, theme, and the React, Vue, Svelte, Solid and Angular wrappers
```
```js
import '@prismora/elements/css/foundation.css';   // tokens, theme, base (≈23 KB gzip)
import '@prismora/elements/card';        // import only the elements you use;
import '@prismora/elements/input';       // each brings its own CSS
import '@prismora/elements/button';
```
With a full theme from `prismora theme build`, replace the foundation import above with `@prismora/elements/css/foundation-core.css` and import your generated CSS next. [Choose a stylesheet](https://www.prismora.design/docs/theming#stylesheets) for the components you use.

Prototyping? `import '@prismora/elements/css'` + `import '@prismora/elements/define'` loads everything.
```html
<pm-card heading="Welcome" surface="glass">
  <pm-input label="Email" type="email" required></pm-input>
  <pm-button slot="footer">Continue</pm-button>
</pm-card>
```
Custom theme: `npx @prismora/cli init`, or design one in the generator and `npx @prismora/cli theme import "<link>" -o theme.css`.

AI agents: `claude mcp add prismora -- npx -y @prismora/mcp` (or let `prismora init` write the MCP config).
Having trouble? See [troubleshooting](https://www.prismora.design/docs/troubleshooting).

## Packages
| Package | |
|---|---|
| `@prismora/elements/css` | Tokens, default theme, surfaces, component CSS (zero JS) |
| `@prismora/elements` | Web components + `components.json` |
| `@prismora/elements/react` · `vue` · `svelte` · `solid` · `angular` | Generated framework wrappers |
| `@prismora/elements/theme` | `defineTheme`, theme compiler, exporters, runtime switcher |
| `@prismora/elements/color` | OKLCH palette engine and contrast tools |
| `@prismora/elements/tokens` · `@prismora/elements/motion` · `@prismora/icons` | Primitives, motion, icons |
| `@prismora/fonts` | 12 self-hosted OFL variable fonts and 8 pairings (`data-font="editorial"`); prose (`.pm-prose`) and text utilities ship in `@prismora/elements/css` |
| `@prismora/cli` (command `prismora`) | Set-up, templates, theme build, `doctor`, `update` |
| `@prismora/mcp` | MCP server for AI agents |

## Development
Requires [Bun](https://bun.sh) and Chrome (for browser tests).
```sh
bun install
bun run dev      # docs site + generator at http://localhost:5173
bun run build && bun run typecheck && bun run lint && bun run test   # what to run before a pull request
bun test tests/components.test.ts   # one browser suite (tests/ has a11y, rtl, mobile, templates, budgets, …)
```
CI runs every suite on each push and pull request. See [CONTRIBUTING.md](CONTRIBUTING.md) to get started and
[AGENTS.md](AGENTS.md) for the map of the code base and its conventions.

## Status, versions and browsers
Prismora is before 1.0. All packages share one version; patch releases only fix, minor releases may change public
API and say how to migrate. [Versioning policy](https://www.prismora.design/docs/versioning) ·
[Changelog](CHANGELOG.md) · [Upgrade guide](https://www.prismora.design/docs/upgrading) · [Roadmap](ROADMAP.md).

Supported browsers: Chrome and Edge 123, Firefox 128, Safari 17.5 and newer
([what sets these](https://www.prismora.design/docs/browser-support)). The browser suites run in Chrome, Firefox and
WebKit (`BROWSER=firefox bun test tests/components.test.ts`).

## Community
- Questions, ideas and things you built: [Discussions](https://github.com/axxra/prismora/discussions)
- Bugs: [Issues](https://github.com/axxra/prismora/issues/new/choose)
- Security: see [SECURITY.md](SECURITY.md) (please do not open a public issue)
- Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md)

## Licence

[MIT](LICENSE). Icons are drawn by Lucide (ISC), brand marks come from Simple Icons (CC0, a few with their own licence listed in `packages/icons/LICENSE`) and fonts are under the SIL
Open Font License: see [NOTICE.md](NOTICE.md).
