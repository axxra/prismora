# @prismora/elements

Prismora web components (Lit): 100+ accessible elements that work in any framework or plain HTML.

```sh
npm install @prismora/elements @prismora/css
```

```ts
import '@prismora/css/foundation.css';
import '@prismora/elements/button';   // registers <pm-button>; import only the elements you use
import '@prismora/elements/dialog';
// or all of them: import '@prismora/elements/define';
```

```html
<pm-button variant="solid" icon-start="plus">New project</pm-button>
```

Without a bundler, load `dist/prismora.standalone.js` from a CDN (it includes Lit and registers every element).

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
| `@prismora/elements/catalog` | Each element's demo markup, and `snippet()`, which turns HTML into each framework's code |
| `@prismora/elements/patterns` | The page templates (`PATTERNS`); `@prismora/elements/patterns/sources` has their data and behaviour files as text |
| `@prismora/elements/manifest` | The element API (attributes, events, slots, parts) as typed data; `@prismora/elements/components.json` is the same as JSON |
| `@prismora/elements/custom-elements.json` | The standard Custom Elements Manifest, for editors and Storybook |
| `@prismora/elements/version` | `VERSION` |

Documentation: [www.prismora.design/components](https://www.prismora.design/components) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
