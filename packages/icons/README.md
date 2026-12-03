# @prismora/icons

Prismora icons: tree-shakable SVG icons on a 24 px grid, as named exports.

```sh
npm install @prismora/icons
```

```ts
import { registerIcons } from '@prismora/elements/icon';
import { check, moon, sun } from '@prismora/icons';
registerIcons([check, moon, sun]); // then <pm-icon name="check"> or icon-start="moon"
```

Documentation: [prismora.design/docs/icons](https://prismora.design/docs/icons) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
