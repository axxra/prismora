# Prismora × Fyrqo

The example extends the setup from `prismora init`. The root layout loads the foundation and theme CSS. The no-flash script in `fyrqo.config.ts` applies saved choices before paint.

- The header loads `ModeToggle` immediately. Its button uses a text label, so the header needs no icon registration. It releases its theme controller on unmount.
- The profile page renders HTML on the server. `Profile client:visible` registers the form controls as the section approaches the viewport. The static card and badge use HTML and their individual stylesheets. Bind `onPm-input` and `onPm-change` to the controls that own each event. Both controls emit `pm-change` with different details.
- The help page keeps its native button stationary while the heading enters. A click, tap, Enter or Space loads the dialog module. Visiting Help directly skips the profile controls.

The example opts into client navigation and split CSS. The Brotli budget in `fyrqo.config.ts` covers the entire two-page JavaScript build, including the router and the deferred dialog. For document navigation, remove the navigation option. The loading report shows which modules each page can request.

```sh
bun run dev
bun run build
bunx fyrqo build --report files
bunx prismora doctor --imports --offline --json
```

For the optional tag registry, see [typed HTML and JSX](https://www.prismora.design/docs/frameworks#fyrqo-typed-elements). Check `imports.byRoute` for the registration owner before moving a shared import. A tag registered by an earlier page can hide a problem on a direct visit.

## Optional static shadow controls

The [static rendering example](https://www.prismora.design/docs/ssr#fyrqo) builds a standalone page with Lit shadow content. It leaves this app’s client navigation and bundle unchanged. The [fixture](../../tests/ssr/fyrqo.mts) uses this workspace’s installed Fyrqo and strict TypeScript config in a temporary directory. The [browser test](../../tests/ssr/verify.mts) delays the hydration module until the controls are visible and checks that the same nodes receive events and updates.

From the repository root with the workspace installed and Chrome available, run

```sh
(cd tests/ssr && bun install --frozen-lockfile --ignore-scripts)
bun run build:css
NODE_ENV=production BROWSER=chromium bun tests/ssr/verify.mts
```
