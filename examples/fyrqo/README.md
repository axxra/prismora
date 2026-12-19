# Prismora × Fyrqo

The example extends the setup from `prismora init`. The root layout loads the foundation and theme CSS. The no-flash script in `fyrqo.config.ts` applies saved choices before paint.

- The header loads `ModeToggle` immediately. It imports the shared button and releases its theme controller on unmount.
- The profile page renders HTML on the server. `Profile client:visible` registers the form controls as the section approaches the viewport. The static badge uses just its stylesheet. Bind `onPm-input` and `onPm-change` to the controls that own each event. Both controls emit `pm-change` with different details.
- The help page keeps its native button stationary while the heading enters. A click, tap, Enter or Space loads the dialog module. Visiting Help directly skips the profile controls.

The example opts into client navigation and split CSS. The 41 KiB Brotli budget covers the entire two-page JavaScript build, including the router and the deferred dialog. For document navigation, remove the navigation option. The loading report shows which modules each page can request.

```sh
bun run dev
bun run build
bunx fyrqo build --report files
bunx prismora doctor --imports --offline --json
```
