# Roadmap

What Prismora is working towards, in order. Dates are not promised; scope per release is. What already shipped is in
[CHANGELOG.md](CHANGELOG.md). Suggest or vote on items in [Discussions](https://github.com/axxra/prismora/discussions).

## 0.2 (in progress)

- **App shell**: `pm-app` and `pm-app-bar` for sidebar, rail and top-navigation apps, with a designed tablet layout and
  native phone behaviour (tab bar with "More", large titles, back navigation, safe areas, action bars).
- **Templates you can ship**: every template gets typed sample data, working controls in every framework, loading /
  empty / error states, and designed phone and tablet layouts.
- **Icons**: about 450 icons from Lucide plus brand marks, with licences stated.
- **More building blocks**: marquee, compare slider, filter bar, bulk actions, kanban, wizard, notification centre,
  more chart types, an opt-in utilities stylesheet and small JavaScript helpers.
- **Project foundations**: CI on every push, a public API contract test, changelog, contributing guide and security
  policy.

## 0.3

- Whatever 0.2 defers (listed here when 0.2 is released).
- Server rendering of element markup (declarative shadow DOM) for the frameworks that can use it.
- Localisation: one place to set the strings of every element, with shipped translations.
- A Figma library generated from the same tokens.
- Visual regression tests in CI.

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
