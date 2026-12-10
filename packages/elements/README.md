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

Documentation: [www.prismora.design/components](https://www.prismora.design/components) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
