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

Nothing about a surface is fixed: light direction, shadow depth, softness, strength and colour, border width, and
what glass, gradient and neumorphic surfaces are made of are all options.

```ts
export default defineTheme({
  seed: '#6d28d9',
  surface: 'neumorphic',
  shadow: { angle: 315, depth: 1.5, strength: 0.8 }, // angle: where the light comes from (0 = above)
  border: { width: 1 },
  neumorphic: { curve: 0.4 },
});
```

Each one is also a custom property (`--pm-shadow-depth`, `--pm-light-angle`, …) that can be set on any element with
`data-surface`, and `STYLE_CONTROLS` lists them all with label, range, step and default, to build your own sliders.
[All controls](https://www.prismora.design/docs/surfaces#controls).

A surface is a set of role tokens (`--pm-sf-page`, `--pm-sf-bg`, `--pm-sf-region-bg`, `--pm-sf-float-bg`,
`--pm-sf-hover` and the rest), and every component and the app shell paint only with them, so one attribute
changes the whole app. `SURFACE_TOKENS` lists the roles; `Record<SurfaceToken, string>` types a surface of your
own. [The roles](https://www.prismora.design/docs/surfaces#contract).

Build it with `npx @prismora/cli theme build`. In the browser:

```ts
import { ThemeController } from '@prismora/theme';
const theme = new ThemeController();
button.addEventListener('click', () => theme.flip()); // light ⇄ dark, saved
theme.tune({ '--pm-shadow-depth': 1.5 });             // a visitor's own fine-tuning, saved too
theme.set({ transition: 'prism' });                  // how colour changes play out: fade, circle, wipe, prism, blur, none
```

`@prismora/theme/browser` is the runtime alone (`ThemeController` and the no-flash script, about 3 KB), built for
pages without a bundler: load it from a CDN as in [CDN & script tags](https://www.prismora.design/docs/cdn#theme).

Documentation: [www.prismora.design/docs/theming](https://www.prismora.design/docs/theming) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
