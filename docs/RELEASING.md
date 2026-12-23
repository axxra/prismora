# Releasing to npm

All public packages (everything in `packages/` except `@prismora/brand`) share one version and are released
together. In the repo they export TypeScript sources; `tools/pack.ts` stages each one with compiled JavaScript and
type declarations in `.publish/<dir>/` and packs it (see the comment at the top of that file).

## Normal release (GitHub Actions, no token)

```sh
bun tools/version.ts 0.4.0            # same version in every package, dates the changelog's "Unreleased" section, notes the no-flash script's hash, refreshes bun.lock
git commit -am "Release 0.4.0" && git tag v0.4.0
git push && git push --tags            # .github/workflows/release.yml builds, tests and publishes
```

The workflow first checks that every package has the tag's version and that `CHANGELOG.md` has a section for it
(`tools/release-check.ts`), and after publishing creates the GitHub Release from that section.
The release includes the default [Figma variables](figma.md) as a JSON file per mode. Re-running publication preserves existing files.
The build and tests run with read access. The npm job publishes the checked archives with scripts disabled
using trusted publishing (OIDC) and adds provenance. A separate job creates the GitHub Release and moves the site. It waits for approval if the `npm`
environment requires a reviewer, and skips packages whose version is already on npm, so a failed run can be re-run.

## The create launcher

`create-prismora` is a small launcher for `@prismora/cli init`. Its published dependency points
at the exact CLI version, and the packing check compares the two dry runs on Node and Bun.
Give the unscoped package the same npm trusted publisher as the scoped packages, including
the `npm` environment. On a normal release the scoped packages publish first. The launcher
and the site then run independently. A launcher error fails its job and leaves the other
packages, GitHub release and site deployment intact.

If the launcher is missing for the latest published CLI, run the Release workflow manually
on `main`. This path accepts the newest stable tag on main, checks its version against the
workspace and npm, and publishes only a missing `create-prismora`. It leaves the existing
release, scoped packages, Figma files and site untouched.

## The packages that moved into @prismora/elements (0.7.0)

Since 0.7 the CSS, tokens, theme, colour, motion and the framework wrappers are subpaths of `@prismora/elements`
([decision](rfcs/0001-one-package.md)). Their old names (`@prismora/css`, `tokens`, `theme`, `color`, `motion`,
`react`, `vue`, `svelte`, `solid`, `angular`) get one last release, at 0.7.0 (`MOVED_IN` in
`packages/cli/src/moved.ts`): a package that depends on `@prismora/elements` (`>=0.7.0`) and re-exports the new
import paths, so apps that still import an old name keep working. `tools/publish-moved.ts` writes them, with
`deprecations.json`, into `.publish/moved/`:

```sh
bun run build && bun tools/publish-moved.ts     # look at .publish/moved/ (nothing is published)
```

The workflow published these once at 0.7.0. Current releases publish only the active packages.
The original deprecation process covered every version, including installs of older versions.

```sh
npm login --auth-type=web
sh .publish/moved/deprecate.sh    # npm deprecate '@prismora/css@<=0.7.0' "Moved into @prismora/elements: import from '@prismora/elements/css'", …
```

`npx @prismora/cli doctor` warns about a moved package in an app, and the upgrade guide
(`/docs/upgrading`) has every old and new path.

## The live site

Cloudflare Pages deploys the branch **`site`** to www.prismora.design: the release workflow moves it to each new
release once the packages are on npm, so the site documents exactly what is released. Work merged to main appears
there with the next release. In the Cloudflare dashboard (Workers & Pages → the project → Settings → Build → Branch
control) the production branch is `site`, and `main` is not built as a preview, so no public copy of unreleased work
exists. Every other branch only builds as a preview at `<branch>.<project>.pages.dev` (not indexed). The release
workflow stops a tag that is not on main (or on the branch of an earlier line, see below). No other
www.prismora.design subdomains exist.

The site build leaves the static adapter's files in `apps/site/dist/static` for `bun run preview`. It stages
the same public files in `apps/site/build` for Pages. This directory can be uploaded on its own. The two
copies share file data through hard links where supported. Rebuild to update them. The rest of `dist`
contains build and server files and stays private.

Check the Pages result on the production commit separately from the npm workflow. Verify the version and
`llms.txt` on the public host after deployment. A failed upload can be retried from the Pages dashboard
without publishing the packages again.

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
   line is tagged on that branch and published by the same workflow. An older tag publishes under
   `line-<major>.<minor>` and leaves `latest` and the site unchanged. For example,
   `npm install @prismora/elements@line-0.14` selects the most recently published patch on that line.
   To pin a particular patch, use its full version.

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

The **Template controls** workflow compiles the pages emitted by `prismora add` and runs the gallery's browser
suite against each generated project. It uses the compilers installed with the examples, so no app needs to be
created or installed by hand; Svelte and Angular pages pass the framework's own type check first. After `bun install --frozen-lockfile` and `bun run build`, run a single target locally
with Chrome on PATH or `CHROME_PATH` set. The targets are `html`, `react`, `vue`, `svelte`, `solid`, `angular` and
`fyrqo`. Leaving out `PRISMORA_TEMPLATE` exercises the built site's previews.

```sh
PRISMORA_TEMPLATE=svelte bun test tests/templates.test.ts
```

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
