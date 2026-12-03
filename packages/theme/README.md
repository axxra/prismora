# @prismora/theme

Prismora themes: define a theme from one seed colour, build its CSS, switch light/dark at runtime without a flash.

```sh
npm install @prismora/theme
```

```ts
// prismora.theme.ts
import { defineTheme } from '@prismora/theme';
export default defineTheme({ seed: '#6d28d9', surface: 'glass', radius: 'soft' });
```

Build it with `npx @prismora/cli theme build`. In the browser:

```ts
import { ThemeController } from '@prismora/theme';
const theme = new ThemeController();
button.addEventListener('click', () => theme.flip()); // light ⇄ dark, saved
```

Documentation: [prismora.design/docs/theming](https://prismora.design/docs/theming) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
