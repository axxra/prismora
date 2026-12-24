# @prismora/elements

Prismora in one package: 100+ accessible web components (Lit) that work in any framework or plain HTML, the layered
CSS, the theme engine (one seed colour, every theme), tokens, colour and motion, and the React, Vue, Svelte, Solid and
Angular wrappers.

```sh
npm install @prismora/elements
```

```ts
import '@prismora/elements/css/foundation.css';
import '@prismora/elements/button';   // registers <pm-button>; import only the elements you use
import '@prismora/elements/dialog';
// or all of them: import '@prismora/elements/define';
```

```html
<pm-button variant="solid" icon-start="plus">New project</pm-button>
```

Without a bundler, load `dist/prismora.standalone.js` from a CDN (it includes Lit and registers every element).

Until 0.7 the CSS, the theme, tokens, colour, motion and each wrapper were packages of their own (`@prismora/css`,
`@prismora/react`, …). They are subpaths of this package now: the [upgrade guide](https://www.prismora.design/docs/upgrading)
has the old and new import of each.

## Entry points

| Import | Gives |
|---|---|
| `@prismora/elements/<name>` | One element (`button`, `data-table`, …): registers its tag and brings its CSS |
| `@prismora/elements/define` | Registers every element |
| `@prismora/elements` | Every element class and type, and the helpers below (registers every tag) |
| `@prismora/elements/toast` | `toast()`: a notification from anywhere |
| `@prismora/elements/confirm` | `confirm()` and `alert()`: a dialog whose promise resolves with the answer |
| `@prismora/elements/sheet` | `setMobile()`, `isMobile()`, `isPhone()`, `onMobileChange()`: the phone mode ([Mobile](https://www.prismora.design/docs/mobile)) |
| `@prismora/elements/layout` | `appSize()`, `onAppSize()`: the app shell's size class (phone, tablet or desktop) |
| `@prismora/elements/native` | For apps on the home screen: `isStandalone()`, `haptic()`, `onBack()`, `syncThemeColor()`, `trackKeyboard()`, `autoNative()` |
| `@prismora/elements/app-transition` | `viewTransition()`: page changes that slide like an app |
| `@prismora/elements/utils` | Hotkeys, formatters, CSV, stored state, debounce; also one file at a time ([the list](https://www.prismora.design/components/utilities#helpers)) |
| `@prismora/elements/highlight` | `highlight()`: the syntax highlighter of `<pm-code-block>`, on the server or in the browser |
| `@prismora/elements/qr` | `qrMatrix()`, `qrPath()`: the QR code encoder of `<pm-qr-code>` |
| `@prismora/elements/ai` | AI answers drawn as components ([AI responses](https://www.prismora.design/docs/ai-responses)) |
| `@prismora/elements/catalog` | Each element's demo markup, `snippet()`, which turns HTML into each framework's code with its imports, and `snippetSheets()`, the style sheets for the classes in that code. Uses compact registration and attribute tables. Import the manifest if you need full descriptions or events. |
| `@prismora/elements/patterns` | The page templates (`PATTERNS`); `@prismora/elements/patterns/sources` has their data and behaviour files as text |
| `@prismora/elements/manifest` | The element API (attributes, events, slots, parts) as typed data; `@prismora/elements/components.json` is the same as JSON |
| `@prismora/elements/custom-elements.json` | The standard Custom Elements Manifest, for editors and Storybook |
| `@prismora/elements/version` | `VERSION` |

## Component languages

Set `lang` and `dir` on the document or a section. Load only the message packs the page uses.

```ts
import { provideMessages } from '@prismora/elements/utils/locale'
import { fr } from '@prismora/elements/utils/fr'

const dispose = provideMessages(document, { fr })
// Call dispose() when the page no longer owns these messages.
```

The [language guide](https://www.prismora.design/docs/localization) covers plain HTML, Arabic, custom labels, keyboard controls and the `translatable` flag in the [custom elements manifest](./custom-elements.json).

## CSS

Tokens, reset, layout utilities and the class-based styles of every component, in cascade layers. Works without
JavaScript: `<button class="pm-button" data-variant="solid">Save</button>`.

| Import | Holds |
|---|---|
| `@prismora/elements/css` | Everything: foundation, the default theme and every component's classes |
| `@prismora/elements/css/base.css` | Reset, global accessibility, motion, surfaces and tone for a complete generated theme. Add component imports as needed. |
| `@prismora/elements/css/layout.css` | Optional layout and spacing helpers for `base.css`. |
| `@prismora/elements/css/foundation-core.css` | Base styles, motion, tone, typography and layout for selected components. Supply the complete theme, including surfaces. |
| `@prismora/elements/css/foundation.css` | Tokens, the default theme, reset, base, surfaces, typography and layout, without component CSS |
| `@prismora/elements/css/core.css` | Everything except the default theme, to pair with your own theme CSS |
| `@prismora/elements/css/theme.css` | The default theme alone |
| `@prismora/elements/css/typography.css` | Prose (`.pm-prose`) and the text utilities alone |
| `@prismora/elements/css/components/<name>.css` | One component's classes. An element brings its own styles: import this for classes that you write yourself |
| `@prismora/elements/css/utilities.css` | The opt-in utility classes (spacing, size, colour), not part of `@prismora/elements/css` |
| `@prismora/elements/css/src/<file>.css` | The source of each stylesheet, with its comments (the built files have none), for reading |

Use one base sheet. For selected elements with a custom theme, import `@prismora/elements/css/foundation-core.css` and then the CSS from `prismora theme build`. For the full set of component classes, use `core.css` with that theme. Keep `foundation.css` if you use the default palette or supply only overrides. Register each tag with its module.

## Theme, tokens, colour and motion

```ts
// prismora.theme.ts: build it with `npx @prismora/cli theme build`
import { defineTheme } from '@prismora/elements/theme';
export default defineTheme({ seed: '#6d28d9', surface: 'glass', radius: 'soft' });
```

```ts
import { ThemeController } from '@prismora/elements/theme';
const theme = new ThemeController();
button.addEventListener('click', () => theme.flip()); // light ⇄ dark, saved
theme.tune({ '--pm-shadow-depth': 1.5 });             // a visitor's own fine-tuning, saved too
```

| Import | Gives |
|---|---|
| `@prismora/elements/theme` | `defineTheme()`, the theme CSS compiler, exporters, share links, `ThemeController`, `noFlashScript`, `STYLE_CONTROLS` and `SURFACE_TOKENS` ([Theming](https://www.prismora.design/docs/theming)) |
| `@prismora/elements/theme/browser` | The runtime alone (`ThemeController` and the no-flash script, ≈4.5 KB gzip), built for pages without a bundler ([CDN](https://www.prismora.design/docs/cdn#theme)) |
| `@prismora/elements/tokens` | Spacing, radius, type scale, font pairings, elevation, z-index and breakpoints ([Tokens](https://www.prismora.design/docs/tokens)) |
| `@prismora/elements/color` | OKLCH palettes from one seed, harmonies, gamut mapping, WCAG/APCA contrast ([Colour](https://www.prismora.design/docs/color)) |
| `@prismora/elements/motion` | Durations, easings and spring curves as CSS `linear()` functions, view transition helpers ([Motion](https://www.prismora.design/docs/motion)) |

## Frameworks

The wrappers are subpaths too. Each framework is an optional peer dependency: an app has its own, and nothing else
is installed.

| Import | Gives |
|---|---|
| `@prismora/elements/react` | React components (18.2 and later): typed props, camelCase events (`onPmChange`), server rendering |
| `@prismora/elements/vue` | Vue 3 components with `v-model` and typed props |
| `@prismora/elements/svelte` | Svelte 5 components with `bind:value` and typed props |
| `@prismora/elements/solid` | Solid JSX typings for the `<pm-*>` tags |
| `@prismora/elements/angular` | `PRISMORA_FORMS`: `ngModel` and `formControl` on the form controls (Angular's partial-compilation format) |

```tsx
import '@prismora/elements/css/foundation.css';
import { Button } from '@prismora/elements/react';

export function Save() {
  return <Button variant="solid" onClick={() => save()}>Save</Button>;
}
```

Each React, Vue and Svelte component registers its element on import, so unused ones are tree-shaken. Setup for each
framework: [Frameworks](https://www.prismora.design/docs/frameworks).

Documentation: [www.prismora.design/components](https://www.prismora.design/components) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
