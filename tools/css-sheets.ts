/**
 * Per-component sheets an app imports by name only: they hold what a widely used CSS bundler cannot parse yet (a
 * scroll-state container query). They are built as dist/components/<name>.css and nothing else: no bundle
 * (prismora.css, core.css), no other sheet and no element carries them. test/css/bundlers.test.ts bundles every
 * other sheet with Bun and with Lightning CSS.
 */
export const OPT_IN: ReadonlySet<string> = new Set(['sticky-stuck']);
