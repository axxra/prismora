# Roadmap

What Prismora is working towards, in order. Dates are not promised; scope per release is. What already shipped is in
[CHANGELOG.md](CHANGELOG.md). Suggest or vote on items in [Discussions](https://github.com/axxra/prismora/discussions).

## Production coverage

- Native controls have a separate import path internally. Size checks cover a native menu and a single shadow element as well as complete applications.
- The [SSR guide](https://www.prismora.design/docs/ssr#declarative-shadow-dom) lists the complete rendering contract. `@prismora/elements/ssr` groups every tag by server-rendered shadow DOM, light DOM, or browser-created internals. CI checks the groups against the manifest and tests the shadow group in a browser.
- The template controls workflow exercises every generated framework format. Phone checks cover the overlay families. The preview preserves its controls across appearance changes.
- [Figma variables](docs/figma.md) come from the same tokens as CSS. A release includes light and dark files.
- The element manifest includes the former package names and replacement imports used by the CLI.
- The [AI response guide](https://www.prismora.design/docs/ai-responses) covers scoped and compact prompts. Run `bun tools/ai-eval.ts --prompts` to collect prompts and `bun tools/ai-eval.ts --input answers.json` to score model answers using the format in `tools/ai-manual.json`. The checked-in examples are a single-session smoke test. Compare independent runs before choosing a model.

## Adding a component

Assign its rendering group, verify first paint and interaction, add regression tests and update
the guide and catalogue. Add AI response types only for demonstrated use cases. Record changes
to package entry points in [docs/rfcs](docs/rfcs).

## 1.0

1.0 is a promise about stability, not a feature list. It ships when all of these hold:

- The public API (element tags, attributes, events, slots, parts, package exports, `--pm-*` tokens, CLI flags and
  `prismora.json`) has had no breaking change for one full minor release.
- The deprecation policy is in force: anything removed was first deprecated, with a console warning and a migration
  note, for at least one minor release.
- CI is green on every push for that whole cycle, including the browser, accessibility and size-budget suites.
- Every supported framework has a reference app that is built and browser-tested in CI.

After 1.0, breaking changes only happen in major versions.

## Not planned

- A JavaScript styling runtime (CSS-in-JS). Themes are plain CSS custom properties.
- Wrappers that re-implement elements per framework. The elements are web components; wrappers only add typings and
  bindings.
