# Releasing to npm

All public packages (everything in `packages/` except `@prismora/brand`) share one version and are released
together. In the repo they export TypeScript sources; `tools/pack.ts` stages each one with compiled JavaScript and
type declarations in `.publish/<dir>/` and packs it (see the comment at the top of that file).

## Normal release (GitHub Actions, no token)

```sh
bun tools/version.ts 0.4.0            # same version in every package, dates the changelog's "Unreleased" section, refreshes bun.lock
git commit -am "Release 0.4.0" && git tag v0.4.0
git push && git push --tags            # .github/workflows/release.yml builds, tests and publishes
```

The workflow first checks that every package has the tag's version and that `CHANGELOG.md` has a section for it
(`tools/release-check.ts`), and after publishing creates the GitHub Release from that section.
The workflow uses npm trusted publishing (OIDC) and adds provenance. It waits for approval if the `npm`
environment requires a reviewer, and skips packages whose version is already on npm, so a failed run can be re-run.

## The live site (prismora.design) documents what is on npm

Cloudflare Pages deploys the branch **`site`** to prismora.design (its production branch); main and every other
branch only build as previews at `<branch>.<project>.pages.dev`, never on a prismora.design address. So the site never
shows work that is not released, and never mixes versions:

- The release workflow moves `site` to the release commit after publishing (forward only: a patch of an earlier
  line never takes it back).
- A build of `site` with entries under "Unreleased" in CHANGELOG.md stops (`apps/site/vite.config.ts`), so main
  cannot reach the live site even by mistake.
- A correction to the live docs between releases (a typo, a wrong example, no new feature) is a commit on `site`,
  with no changelog entry, then merged into main (`git merge origin/site`) so the next release contains it and
  `site` keeps moving forward.
- No other prismora.design subdomains exist.

## Docs of an earlier version (only when people use it)

The site documents the latest version, and by default only that: a release that starts a new line (0.3.x to 0.4.0)
keeps no copy of the old docs. Keep one only when people use that version and cannot move yet (real installs,
issues, a customer on it): it costs a branch and a domain on every release, and a copy nobody reads is clutter.

When it is wanted:

1. `bun tools/version.ts 0.4.0 --keep-docs` adds the outgoing line to `apps/site/src/lib/versions.json` (line, its
   last version, and the address `https://v0-3.prismora.design`) and prints the two commands of step 2.
   `tools/release-check.ts` stops a release whose own line is listed there.
2. Freeze the outgoing line as a branch named `v<line>`, from its last tag: `git branch v0.3 v0.3.0`, then
   `git push origin v0.3`. Cloudflare Pages builds every branch; a branch named `v<major>.<minor>` is built as a
   frozen copy (`CF_PAGES_BRANCH`, see `isArchiveBuild` in `apps/site/src/lib/versions.ts`): every page says it
   documents an earlier version and links to the same page of the latest site, the pages are `noindex`, and the
   version menu reads the newer versions from `https://www.prismora.design/versions.json`.
3. In the Cloudflare dashboard: Workers & Pages → the project → Custom domains → add `v0-3.prismora.design`, then
   in DNS point that record (CNAME) at the branch address `v0-3.<project>.pages.dev` in place of
   `<project>.pages.dev` (until then the domain shows the latest site). Check that the copy shows the
   earlier-version notice before calling it done.
4. A correction to the documentation of an earlier line is a commit on its branch. A patch release of an earlier
   line is tagged on that branch and published by the same workflow.

No copies are kept today: 0.1 and 0.2 had no users when 0.3.0 came out, so their branches were removed (their tags
`v0.1.3` and `v0.2.0` stay; a copy can be made from a tag if it is ever needed).

## Check before releasing

```sh
bun run build && bun run pack          # tarballs in .publish/tarballs/
```

`pack` ends with two checks of the staged packages (`tools/check-packed.ts`): every JavaScript entry is imported in
Node without a DOM, as a server-rendered app does at start-up, and the declarations are type-checked with
`skipLibCheck` off. `tools/version.ts` also writes the `VERSION` constant each package exports
(`packages/*/src/version.ts`).

Then test them the way users meet them: `tools/test-apps.ts` creates a fresh app with each framework's own starter
(Vite React/Vue/Svelte/Solid/Preact/Lit/vanilla, Next.js App and Pages Router, React Router 7, TanStack Start, Nuxt,
SvelteKit, SolidStart, Astro, Qwik, Angular) in `testing/` (git-ignored), runs `prismora init`, `prismora add
dashboard --write` and `prismora doctor`, writes a small app using the components, builds it for production, serves it
and drives it in Chrome (inputs, switch, select, dialog, toast, icons, the generated page, dark mode after reload).
It needs Node + npm on PATH and Chrome. Run it capped, one app or all:

```sh
# unreleased build: local CLI + local tarballs
PRISMORA_CLI="node $PWD/packages/cli/dist/prismora.js" PRISMORA_TARBALLS="$PWD/.publish/tarballs" \
  bun tools/test-apps.ts [react next …] [--fresh] [--stage scaffold|app|build|browser]
# after a release: what users get from npm
bun tools/test-apps.ts --fresh
```

Logs (`init.log`, `add.log`, `doctor.log`, `build.log`) and `screenshot.png` stay in each `testing/<app>/` folder.

## One-time setup (done for 0.1.0)

1. The first version of each package was published by hand (`npm login --auth-type=web`, then `npm publish` in each
   `.publish/<dir>/`, in the order of `.publish/order.json`). The account stages publishes: each version waits under
   npmjs.com → Staged Packages until approved there (or with `npm stage approve`).
   The CLI is `@prismora/cli` (bin `prismora`): npm refuses the unscoped name `prismora` as too close to `prisma`.
2. npmjs.com → each package → Settings → Trusted publishing → GitHub Actions: repository `axxra/prismora`,
   workflow `release.yml`, environment `npm`. Then set "Require two-factor authentication and disallow tokens".
3. GitHub → repository Settings → Environments → `npm` (optionally with yourself as required reviewer).

## Release history and lessons

- **0.1.0** (2026-12-03): first publish by hand. The npm account stages publishes, so each version waited under
  Staged Packages until approved on npmjs.com. Staging left a `0.0.0-stage` placeholder on every package; it is not
  tagged `latest`, so installs never pick it.
- **0.1.1**: first release through GitHub Actions. This validated trusted publishing for all 15 packages. Each
  package's trusted publisher has "Allow npm publish" ticked; without it, npm only lets the workflow stage.
- **0.1.2**: MIT licence field on the framework wrappers. `tools/codegen-wrappers.ts` regenerates their
  package.json, so fields must be set there, and `tools/pack.ts` refuses packages without a licence or description.
- **0.1.3**: found by testing 17 fresh framework apps (`tools/test-apps.ts`). Solid 2 typings and `onPm-*` events
  (Solid 2 removed `on:`); fonts exported as `pairing-*.css`; generated pages register their icons; init supports
  Next.js Pages Router, React Router, TanStack Start, Preact, SolidStart, Qwik and Lit, and installs `@prismora/cli`.

Things to know:

- The CLI is `@prismora/cli` (bin `prismora`). npm refuses the unscoped name `prismora` as too close to `prisma`.
- After a successful run, npm can take a few minutes before every package page and `latest` tag shows the new version.
- GitHub Actions does not start at all while the GitHub account has a billing problem; fix it, then re-run the job.
- bun.lock records workspace versions. `tools/version.ts` runs `bun install` so CI's frozen install passes.
- Angular: `schemas` must be written as `[CUSTOM_ELEMENTS_SCHEMA]` in the app. Angular's compiler cannot read a schemas
  constant exported from a compiled library.
