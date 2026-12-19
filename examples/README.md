# Reference apps

The same small app in every supported framework. Each folder is a complete, working setup that you can copy, and
each matches what `npx @prismora/cli init` writes for that framework. `tests/frameworks.test.ts` builds all of them and checks in a browser
that binding, events, toasts and the light/dark toggle work, with no console errors.

| Folder | Framework | Components | Two-way binding |
| --- | --- | --- | --- |
| [`react-vite`](react-vite) | React 19 + Vite | `@prismora/elements/react` | `value` + `onPmInput` |
| [`nextjs`](nextjs) | Next.js (App Router) | `@prismora/elements/react` | `value` + `onPmInput` |
| [`vue-vite`](vue-vite) | Vue 3 + Vite | `@prismora/elements/vue` | `v-model` |
| [`nuxt`](nuxt) | Nuxt 4 | `@prismora/elements/vue` | `v-model` |
| [`sveltekit`](sveltekit) | SvelteKit (Svelte 5) | `@prismora/elements/svelte` | `bind:value` |
| [`solid-vite`](solid-vite) | Solid + Vite | `<pm-*>` + `@prismora/elements/solid` typings | `prop:value` + `onPm-input` |
| [`angular`](angular) | Angular (standalone, zoneless) | `<pm-*>` + `@prismora/elements/angular` | `[(ngModel)]` |
| [`astro`](astro) | Astro | `<pm-*>` | DOM events |
| [`html`](html) | No build step | `prismora.standalone.js` | DOM events |

## Start your own

```sh
npx @prismora/cli init          # asks a few questions, then wires the files below into your app
npx @prismora/cli add dashboard --write
```

Every app has the same pieces:

1. **Theme**: `prismora.theme.ts` (one seed colour) → `prismora theme build` → `prismora.theme.css`.
2. **Styles**: `@prismora/elements/css/foundation-core.css`, a font pairing from `@prismora/fonts`, then your complete theme CSS. Plain HTML uses `core.css` for the full set of component classes.
3. **No-flash script**: `noFlashScript` from `@prismora/elements/theme`, inline at the top of `<head>`, so the saved
   light/dark choice applies before first paint.
4. **Components**: the framework wrapper (React, Vue, Svelte), or the elements themselves (Solid, Angular, Astro,
   HTML).
5. **Phone layout**: `mobile` on `<html>` gives native patterns (bottom sheets, swipe actions, tab bar); remove it
   for a responsive web layout.

See [troubleshooting](https://www.prismora.design/docs/troubleshooting) for SSR, CSP, custom elements and other edge
cases.
