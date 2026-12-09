# Prismora × Fyrqo

What `prismora init` writes in a [Fyrqo](https://www.fyrqo.com) app: the styles in the root layout
(`src/routes/+layout.tsx`), the no-flash theme script in `fyrqo.config.ts` (`app.head`), and the elements registered
by the island that uses them (`src/components/Profile.tsx`). Pages without islands ship no JavaScript.

```sh
bun run dev     # prismora theme build && fyrqo dev
bun run build   # static site in dist/static
```
