# @prismora/css

Prismora CSS: tokens, reset, layout utilities and the class-based styles of every component, in cascade layers.

```sh
npm install @prismora/css
```

```ts
import '@prismora/css';                 // everything
// or only what you need:
import '@prismora/css/foundation.css';  // tokens, reset, base, typography
import '@prismora/css/components/button.css';
```

| Import | Holds |
|---|---|
| `@prismora/css` | Everything: foundation, the default theme and every component's classes |
| `@prismora/css/foundation.css` | Tokens, the default theme, reset, base, surfaces, typography and layout, without component CSS |
| `@prismora/css/core.css` | Everything except the default theme, to pair with your own theme CSS |
| `@prismora/css/theme.css` | The default theme alone |
| `@prismora/css/typography.css` | Prose (`.pm-prose`) and the text utilities alone |
| `@prismora/css/components/<name>.css` | One component's classes |
| `@prismora/css/utilities.css` | The opt-in utility classes (spacing, size, colour), not part of `@prismora/css` |
| `@prismora/css/src/<file>.css` | The source of each stylesheet, with its comments (the built files have none), for reading |

Works without JavaScript: `<button class="pm-button" data-variant="solid">Save</button>`. Generate your theme with
`npx @prismora/cli init` or the [theme generator](https://www.prismora.design/generator).

Documentation: [www.prismora.design/docs](https://www.prismora.design/docs) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
