# Contributing to Prismora

Thank you for helping. This page is the short version; [AGENTS.md](AGENTS.md) is the full guide to the code base
(layout, conventions, how to add an element), for people and for AI agents alike.

## Ways to help

- **Report a bug**: open an [issue](https://github.com/axxra/prismora/issues/new/choose) with the smallest markup
  that shows it, the framework and the browser.
- **Ask or propose**: use [Discussions](https://github.com/axxra/prismora/discussions). Questions go to Q&A, ideas
  to Ideas. An idea that is accepted becomes an issue and a line in [ROADMAP.md](ROADMAP.md).
- **Send a change**: small fixes can go straight to a pull request. For a new element, a new template or a change
  to a public API, open an issue first so the design is agreed before you write it.
- **Security problems**: do not open an issue. See [SECURITY.md](SECURITY.md).

## Set-up

You need [Bun](https://bun.sh) 1.4 or newer and Chrome (for the browser tests). Node is only needed for the
packaging checks.

```sh
git clone https://github.com/axxra/prismora.git && cd prismora
bun install
bun run build
bun run dev            # the site and the theme generator at http://localhost:5173
```

## Before you open a pull request

```sh
bun run preflight                      # what CI's first job runs: build, generated files, types, lint, unit tests, pack
bun run preflight --browser components # and the browser suite nearest to your change, in Chrome (see tests/)
```

`bun run preflight` is CI on your machine: a failure it reports is one CI would have reported half an hour later. It
runs every step even after one fails, keeps each step's output in `.preflight/<step>.log`, and ends with
`PREFLIGHT OK` or `PREFLIGHT FAILED: <steps>`. Commit what its build step changes (CSS modules, wrappers,
`components.json`). What each flag adds:

| Flag | Adds |
|---|---|
| `--browser` | the reference apps and the site are built, then every Chrome suite of CI runs, one at a time. Names after the flags choose suites: `--browser mobile components` |
| `--engines` | the Firefox and WebKit suites of CI (`bunx playwright-core install firefox webkit` first); `--engines=webkit` for one engine |
| `--slow` | each browser suite is kept to one processor thread, about what CI's runner gives it (Linux, `taskset`; `--slow=2` for two). A test that reads the page too early passes on a fast machine and fails there |
| `--codeql` | GitHub's code scanning itself, with the workflow's own settings (five to ten minutes; needs the [CodeQL CLI](https://github.com/github/codeql-action/releases) and Node.js). For a push that touches source |

On Linux the browser suites draw with CI's fonts when DejaVu Sans is installed
([tools/ci-fonts.conf](tools/ci-fonts.conf): the runner has no Ubuntu font, and DejaVu Sans is wider).

`PREFLIGHT_WRAP="<command>"` is put in front of every step, for a memory limit or a lock. The repository has no git
hooks: run the command yourself before `git push`. `bun run check` still runs everything in one go, including all
browser suites, and needs a few gigabytes of memory; one or two suites are enough locally, and CI runs all of them
on every pull request.

A pull request is ready when:

- it has a test that fails without the change (a unit test for logic, a browser test for behaviour). A browser test
  waits for what it is about to read (`eventually()`, `updated()`, `settle()` in `tests/serve.ts`), never a fixed
  time: `tools/waits.test.ts` counts the fixed waits, and the count only goes down;
- generated files are committed (the framework wrappers, `packages/elements/src/styles`, `components.json`);
- [CHANGELOG.md](CHANGELOG.md) has a line under "Unreleased" for anything a user can notice, and a **Migration**
  note when something is renamed or removed;
- the docs change with the feature: a new changelog line outside "Fixes" comes with its docs (the site's pages, a
  README, llms.txt or the element's JSDoc and demo), and a Migration note with its section in the
  [upgrade guide](apps/site/src/routes/docs/upgrading/+page.tsx). CI checks it; a line that needs no docs says why:
  `<!-- docs: none, <reason> -->`;
- a size budget in `tests/budget.test.ts` or `tests/treeshake.test.ts` is only raised with a comment that names
  what was added;
- new elements follow "Component API contract" and "Tree-shaking architecture" in AGENTS.md.

## What we look for

- **Accessible first.** Keyboard, screen reader names, focus, contrast in every theme and surface, reduced motion,
  right-to-left. `tests/a11y.test.ts` and `tests/rtl.test.ts` must stay green.
- **Every framework.** Elements are web components; nothing may depend on one framework. Wrappers are generated.
- **Pay for what you use.** One element per module, no new runtime dependencies, shared code out of the base class.
- **Plain words.** Documentation, messages and comments are written for a reader in a hurry.

## Commits and releases

Write the commit subject as what changed for the user ("Date picker: keeps the typed year"). All packages share one
version and are released together by a maintainer: see [docs/RELEASING.md](docs/RELEASING.md) and the
[versioning policy](https://www.prismora.design/docs/versioning).

A change to what is published (a package name, an entry point) is decided first and written down in
[docs/rfcs](docs/rfcs), in a page or two: what changes, why, and how apps move. The first is
[0001: One package](docs/rfcs/0001-one-package.md).

By contributing you agree that your work is released under the [MIT licence](LICENSE), and that you follow the
[Code of Conduct](CODE_OF_CONDUCT.md).
