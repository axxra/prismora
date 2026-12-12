# Roadmap

What Prismora is working towards, in order. Dates are not promised; scope per release is. What already shipped is in
[CHANGELOG.md](CHANGELOG.md). Suggest or vote on items in [Discussions](https://github.com/axxra/prismora/discussions).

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

## Proposals from building www.fyrqo.com on the elements

Moving the Fyrqo site onto Prismora's elements found these. They are proposals, not yet planned for a release; a
new entry point or a change to what is published is decided in [docs/rfcs](docs/rfcs) first.

- **The weight of one element on a page.** Measured with `Bun.build`, minified, brotli, Prismora 0.9.0: Lit alone
  is 4.96 KB; one element costs `pm-kbd` 7.61 KB, `pm-badge` 7.75, `pm-alert` 8.88, `pm-copy-button` 8.93,
  `pm-button` 9.50, `pm-theme-switch` 9.71, `pm-code-block` 11.08, `pm-tabs` 11.51, `pm-command` 12.63 and `pm-nav`
  12.92; theme switch and command together 14.65; theme switch, command, code block, tabs, copy button and toast
  together 21.65. A docs site's whole JavaScript budget is 22 KB, so the 7.5 KB paid on any page with one element
  (Lit, `PmElement` and the foundation sheet as a JavaScript string) is a third of it. Ways down, to measure: the
  foundation sheet adopted once from the document's own CSS (`foundation.css` is on the page already) instead of
  shipped as a string in every bundle; a tier without Lit (`SafeHTMLElement`, as `pm-app` and `pm-menu` are built)
  for elements that only draw their children, such as `pm-kbd`, `pm-badge` and `pm-alert`; and the budget tests
  measuring one element alone, so the floor is watched like the bundles are.
- **The names that moved in 0.7, in the installed package.** `@prismora/cli`'s `moved.ts` lists every old import
  and its new path, but an app that installs only `@prismora/elements` cannot check its own imports against that
  list in a test: the Fyrqo site had to check "every `@prismora/*` import names an installed dependency" instead.
  Ship the list with the elements: as a field
  of `components.json` (already exported, no new entry point) or as a small data entry point
  (`@prismora/elements/moved`), which needs an RFC.
- **Contents that follow the reader** (`.pm-toc`). The docs template's behaviour module has the code that marks the
  section being read (`aria-current="location"` on the link of the last heading above the upper third of the
  screen, on scroll and resize), and every app copies it. A helper in `@prismora/elements/utils` would hold it once:
  `followContents(toc, headings?)`, no Lit, a no-op without a document, returning its undo function as the other
  helpers do; the docs template would then call it.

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
