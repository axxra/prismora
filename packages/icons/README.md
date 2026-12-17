# @prismora/icons

Prismora icons: over 1,100 tree-shakable stroke icons on a 24 px grid in 23 categories (navigation, files, finance,
charts, devices, health, travel, food and more), plus 3,263 brand marks. One named export per icon.

```sh
npm install @prismora/icons
```

```ts
import { registerIcons } from '@prismora/elements/icon';
import { check, moon, sun } from '@prismora/icons';
import { github } from '@prismora/icons/brands';
registerIcons([check, moon, sun, github]); // then <pm-icon name="check"> or icon-start="github"
```

Without elements: `icon(check, { label: 'Done' })` returns SVG markup.

| Entry | Holds |
| --- | --- |
| `@prismora/icons` | Stroke icons and `icon()`, `iconElement()`, `iconDataUrl()` |
| `@prismora/icons/brands` | 3,263 brand marks such as `github`, `stripe`, `visa`, `nike` (filled). A name that starts with a digit is exported with `_` in front: `_1password` |
| `@prismora/icons/lazy` | `loadIcon(name)` for names from user content. Downloads one small group on demand. Unknown names return `undefined` without fetching a group. |
| `@prismora/icons/all` | `ICONS`, `ICON_NAMES`, `iconByName()` for lookup by a runtime string (ships the whole set) |
| `@prismora/icons/meta` | `ICON_GROUPS`, `ICON_WORDS`, `BRAND_ICONS` for icon pickers and search |

The stroke icons are drawn by [Lucide](https://lucide.dev) (ISC licence). Brand marks come from
[Simple Icons](https://simpleicons.org) (CC0, apart from 9 marks whose own licence is listed in `LICENSE`); each
mark is a trademark of its owner.

Documentation: [www.prismora.design/docs/icons](https://www.prismora.design/docs/icons) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
