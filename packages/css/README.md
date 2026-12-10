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

Works without JavaScript: `<button class="pm-button" data-variant="solid">Save</button>`. Generate your theme with
`npx @prismora/cli init` or the [theme generator](https://www.prismora.design/generator).

Documentation: [www.prismora.design/docs](https://www.prismora.design/docs) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
