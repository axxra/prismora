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
bun run build          # regenerates CSS modules, wrappers, components.json: commit what it changes
bun run typecheck
bun run test           # unit tests
bun test tests/components.test.ts    # the browser suite nearest to your change (see tests/)
```

`bun run check` runs everything, including all browser suites, and needs a few gigabytes of memory. Running the one
or two suites your change touches is enough locally: CI runs all of them on every pull request.

A pull request is ready when:

- it has a test that fails without the change (a unit test for logic, a browser test for behaviour);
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
