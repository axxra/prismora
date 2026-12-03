# Third-party notices

Prismora's own code is released under the [MIT licence](LICENSE). It includes or depends on the work below, which
stays under its own licence.

## Included in the published packages

| What | Where | Source | Licence |
| --- | --- | --- | --- |
| Stroke icon drawings | `@prismora/icons` (`icons`, `all`) | [Lucide](https://lucide.dev) | ISC; some icons derive from [Feather](https://feathericons.com), MIT. Full text in `packages/icons/LICENSE` |
| Brand marks | `@prismora/icons/brands` | [Simple Icons](https://simpleicons.org) | CC0 1.0 for the drawings. Each mark is a trademark of its owner: use it only to refer to that brand, and follow the brand's guidelines |

## Installed as dependencies

| What | Used by | Licence |
| --- | --- | --- |
| [Lit](https://lit.dev) | `@prismora/elements` | BSD-3-Clause |
| Variable fonts from [Fontsource](https://fontsource.org): Inter, Figtree, Plus Jakarta Sans, Manrope, DM Sans, Nunito, Space Grotesk, Fraunces, Source Serif 4, Lora, JetBrains Mono, Fira Code | `@prismora/fonts` | SIL Open Font License 1.1 (each font package carries its licence) |
| [Model Context Protocol SDK](https://github.com/modelcontextprotocol/typescript-sdk), [Zod](https://zod.dev) | `@prismora/mcp` | MIT |

Icons are regenerated with `bun run icons` from `packages/icons/icons.list.ts`; the generator copies Lucide's licence
text into the icons package.
