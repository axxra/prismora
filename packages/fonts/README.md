# @prismora/fonts

Prismora font pairings: self-hosted variable fonts (Fontsource) with matching fallbacks.

```sh
npm install @prismora/fonts
```

```ts
import '@prismora/fonts/pairing-inter.css'; // the files of one pairing
```

One font alone is `@prismora/fonts/<font>.css` (`inter.css`, `fraunces.css`, …). `@prismora/fonts/all.css` declares
every font, for font pickers and docs; browsers still download only the faces a page uses.

Pick the pairing in your theme (`typography: { font: 'inter' }`).

Documentation: [www.prismora.design/docs/typography](https://www.prismora.design/docs/typography) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
