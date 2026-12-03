# Releasing to npm

All public packages (everything in `packages/` except `@prismora/brand`) share one version and are released
together. In the repo they export TypeScript sources; `tools/pack.ts` stages each one with compiled JavaScript and
type declarations in `.publish/<dir>/` and packs it (see the comment at the top of that file).

## Normal release (GitHub Actions, no token)

```sh
bun tools/version.ts 0.2.0            # same version in every package
git commit -am "Release 0.2.0" && git tag v0.2.0
git push && git push --tags            # .github/workflows/release.yml builds, tests and publishes
```

The workflow uses npm trusted publishing (OIDC) and adds provenance. It waits for approval if the `npm`
environment requires a reviewer, and skips packages whose version is already on npm, so a failed run can be re-run.

## Check before releasing

```sh
bun run build && bun run pack          # tarballs in .publish/tarballs/
```

Install the tarballs in an empty folder outside the repo with npm (use `overrides` pointing every `@prismora/*` name
at its tarball), then import them in Node and build one of the `examples/` apps against them.

## One-time setup (done for 0.1.0)

1. The first version of each package was published by hand (`npm login --auth-type=web`, then `npm publish` in each
   `.publish/<dir>/`, in the order of `.publish/order.json`). The account stages publishes: each version waits under
   npmjs.com → Staged Packages until approved there (or with `npm stage approve`).
   The CLI is `@prismora/cli` (bin `prismora`): npm refuses the unscoped name `prismora` as too close to `prisma`.
2. npmjs.com → each package → Settings → Trusted publishing → GitHub Actions: repository `axxra/prismora`,
   workflow `release.yml`, environment `npm`. Then set "Require two-factor authentication and disallow tokens".
3. GitHub → repository Settings → Environments → `npm` (optionally with yourself as required reviewer).
