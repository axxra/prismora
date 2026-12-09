# Roadmap

What Prismora is working towards, in order. Dates are not promised; scope per release is. What already shipped is in
[CHANGELOG.md](CHANGELOG.md). Suggest or vote on items in [Discussions](https://github.com/axxra/prismora/discussions).

## 0.2

- **App shell**: `pm-app` and `pm-app-bar` for sidebar, rail and top-navigation apps, with a designed tablet layout and
  native phone behaviour (tab bar with "More", large titles, back navigation, safe areas, action bars).
- **Templates you can ship**: every template gets typed sample data, working controls in every framework, loading /
  empty / error states, and designed phone and tablet layouts.
- **Icons**: over 1,100 icons from Lucide in 23 categories, plus brand marks, with licences stated.
- **More building blocks**: marquee, compare slider, typewriter, kanban, floating action button, collapsible, result
  and status, phone input, cookie consent, an opt-in utilities stylesheet and small JavaScript helpers.
- **AI answers as components**: `<pm-ai-response>` and `@prismora/elements/ai` let the model in a product answer with
  stats, tables, charts and forms from a typed catalogue, safe while it streams.
- **Project foundations**: CI on every push, with the browser suites also run in Firefox and in WebKit (the engine of
  Safari), a public API contract test, changelog, versioning policy, contributing guide, security policy and issue
  templates.

## 0.3

Moved here from 0.2, so that 0.2 could ship with everything in it finished:

- **Templates**: order detail, calendar and scheduler, file manager, audit log, API keys, integrations, support
  tickets, reports, printable invoice, two-factor set-up, invitation, storefront home and catalogue with filters,
  order tracking, features, about, careers, blog index, docs page, status page, and phone-first screens (feed,
  wallet, food order, grouped settings). A template without the app shell for projects that already have one.
  - Done for 0.8: storefront home, catalogue with filters, order tracking, features, about, careers, blog index,
    docs page, status page, the phone-first feed, wallet, food order and grouped settings (a `Phone` category in the
    gallery), and the usage page without the app shell.
  - Done for 0.8: the application templates (order detail, calendar and scheduler, file manager, audit log, API keys,
    integrations, support tickets, reports, printable invoice, two-factor set-up, invitation).
- **App shell** (done, shipping in 0.8): workspace switcher and a ⌘K command palette in the shell template;
  native-phone layouts for pages that do not use the shell (pinned action bar, plans as a snap lane, "Step 2 of 4").
- **Elements**: `pm-scroll-area`, `pm-filter-bar` and `pm-bulk-bar` as elements (they are CSS blocks today),
  `pm-notification-center`, `pm-wizard`, mentions in the composer, image upload with crop, and more chart types
  (stacked area, bar with line, scatter, radar, funnel, heat map, gauge).
- **Site**: filters by tag in the template gallery, a CLI reference page, and a
  Content Security Policy that also limits scripts and styles (the security headers are in place).
- **Tests**: the "add a template and use its controls" step in `tools/test-apps.ts` for all 17 frameworks (it runs
  for the reference template today), every overlay in the phone suite.
- **Generated code**: brand-mark imports in the framework snippets of templates.
- **AI answers**: an adapter that draws [A2UI](https://a2ui.org/) messages with Prismora elements; results measured
  against real models (which components each model uses well, and a shorter prompt where it can be); more
  components in the catalogue (map, calendar, file list) as answers need them.

Also planned for 0.3:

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
