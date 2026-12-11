# 0001: One package

- Date: 2026-12-10
- Status: accepted (decided by the maintainer), ships in 0.7.0
- Like: [Fyrqo RFC 0010](https://github.com/fyrqo/fyrqo/blob/main/docs/rfcs/0010-one-package.md)

## Decision

Prismora is published as one package for apps, `@prismora/elements`, plus four tools and assets that stay separate:
`@prismora/cli`, `@prismora/icons`, `@prismora/fonts` and `@prismora/mcp`. What were ten packages of their own are
subpaths of `@prismora/elements` now:

| Was | Is |
| --- | --- |
| `@prismora/css` (and `/core.css`, `/foundation.css`, `/theme.css`, `/typography.css`, `/utilities.css`, `/components/*`, `/src/*`) | `@prismora/elements/css` (the same paths below it) |
| `@prismora/theme`, `@prismora/theme/browser` | `@prismora/elements/theme`, `@prismora/elements/theme/browser` |
| `@prismora/tokens`, `@prismora/color`, `@prismora/motion` | `@prismora/elements/tokens`, `/color`, `/motion` |
| `@prismora/react`, `vue`, `svelte`, `solid`, `angular` | `@prismora/elements/react`, `/vue`, `/svelte`, `/solid`, `/angular` |

The full list, by entry point, is `MOVED` in [packages/cli/src/moved.ts](../../packages/cli/src/moved.ts).
`@prismora/brand` stays private. No new package names.

## Why

- **One install.** Every app installed `@prismora/elements` and `@prismora/css`, and usually `@prismora/theme` and a
  wrapper: four packages that only work at the same version. The CLI's `doctor` existed partly to catch a mix.
- **Releases of unchanged packages.** All packages share one version, so a fix in one published 15, most of them
  with no change. Dependency bots opened a pull request for each.
- **New packages break trusted publishing.** npm cannot publish a package by OIDC before it exists, so every new
  name needs a manual first publish and a trusted-publisher setup.

The cost: `@prismora/elements` is bigger to download (the wrappers' sources and the CSS). Bundles do not change:
each entry point is its own module and the package stays tree-shakeable. The frameworks are optional peer
dependencies, so nothing is installed for a framework the app does not use.

## Moving without breaking apps

- Each old name gets one last release, 0.7.0, made by [tools/publish-moved.ts](../../tools/publish-moved.ts) and
  published by the release workflow: it depends on `@prismora/elements` (`>=0.7.0`, so the app's newer copy
  satisfies it and no second copy is installed) and re-exports the new path. Its stylesheets are relative
  `@import url()`s of the same files in `@prismora/elements`, which bundlers, `<link>` tags and CDNs all follow.
- The maintainer then runs `npm deprecate` on each (the message names the new import).
- `prismora doctor` warns about a moved package in an app and names its new import; `prismora init` and `add` write
  the new paths; the [upgrade guide](https://www.prismora.design/docs/upgrading) has every old and new import.
