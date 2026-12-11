# Roadmap

What Prismora is working towards, in order. Dates are not promised; scope per release is. What already shipped is in
[CHANGELOG.md](CHANGELOG.md). Suggest or vote on items in [Discussions](https://github.com/axxra/prismora/discussions).

## 0.7: one package

- `@prismora/elements` has the CSS, the theme engine, tokens, colour, motion and the React, Vue, Svelte, Solid and
  Angular wrappers as subpaths ([decision](docs/rfcs/0001-one-package.md)). The old packages get one last release
  that re-exports the new paths, then they are deprecated.

## 0.8: elements

- `pm-scroll-area`, `pm-filter-bar` and `pm-bulk-bar` as elements (they are CSS blocks today).
- `pm-wizard` and `pm-notification-center`.
- Mentions in the composer, and image upload with crop.
- More chart types: stacked area, bar with line, scatter, radar, funnel, heat map and gauge.

## 0.9: app shell and templates

- **App shell**: a workspace switcher and a ⌘K command palette in the shell template; native-phone layouts for pages
  that do not use the shell (pinned action bar, plans as a snap lane, "Step 2 of 4").
- **Templates**: order detail, calendar and scheduler, file manager, audit log, API keys, integrations, support
  tickets, reports, printable invoice, two-factor set-up, invitation, storefront home and catalogue with filters,
  order tracking, features, about, careers, blog index, docs page, status page, and phone-first screens (feed,
  wallet, food order, grouped settings). A template without the app shell for projects that already have one.
- **Site**: filters by tag in the template gallery.

## 0.10: platform

- Server rendering of element markup (declarative shadow DOM) for the frameworks that can use it.
- Localisation: one place to set the strings of every element, with shipped translations.
- **Site**: a CLI reference page, and a Content Security Policy that also limits styles (scripts are limited to the
  site's own files and hashed inline scripts already; styles still allow inline ones).
- **Tests**: the "add a template and use its controls" step in `tools/test-apps.ts` for all 17 frameworks (it runs
  for the reference template today), every overlay in the phone suite, and visual regression tests in CI.
- **Generated code**: brand-mark imports in the framework snippets of templates.
- **AI answers**: an adapter that draws [A2UI](https://a2ui.org/) messages with Prismora elements; results measured
  against real models (which components each model uses well, and a shorter prompt where it can be); more
  components in the catalogue (map, calendar, file list) as answers need them.

## 0.11: design tools

- A Figma library generated from the same tokens.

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
