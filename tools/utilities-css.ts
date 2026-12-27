/**
 * The opt-in utility classes: `@prismora/elements/css/utilities.css` (not part of prismora.css).
 *
 * One list is the source of the CSS and of the table on the site's utilities page, so the two cannot drift.
 * Every value is a theme token. Text utilities (`.pm-text-lg`, `.pm-weight-bold`, `.pm-truncate`) and the layout
 * primitives (`.pm-stack`, `.pm-cluster`, `.pm-gap-4`) are in the core bundle already and are not repeated here.
 */
const SPACE = ['0', '1', '2', '3', '4', '5', '6', '8', '10', '12', '16'];
const TONES = ['accent', 'success', 'warning', 'danger', 'info'];

export interface UtilityGroup { id: string; title: string; note: string; rules: [selector: string, declarations: string][]; extra?: string | undefined }

const scale = (prefix: string, props: string, values = SPACE): [string, string][] =>
  values.map((v) => [`.pm-${prefix}-${v}`, props.split(',').map((p) => `${p.trim()}: var(--pm-space-${v})`).join('; ')]);

/** A ground in a solid colour: its text, the ring in the colour of that text, what a button without a fill gets under the pointer, and selected text, in the two colours the other way round. */
const onSolid = (ground: string, text: string, hover = 'initial') =>
  `background-color: ${ground}; color: ${text}; --pm-ring: var(--pm-ring-width, 2px) solid ${text}; --_hover: ${hover}; --_selection: ${text}; --_selected: ${ground}`;
/**
 * What stands on such a ground takes the colour of its text: links, muted text and buttons without a fill
 * (packages/elements/css/src/recipes.css, "On a ground with a colour").
 */
const SOLID_GROUNDS = `${['.pm-bg-inverse', ...TONES.map((t) => `.pm-bg-${t}-solid`)].join(', ')} { --_link: currentColor; --_link-line: underline; --_ink: currentColor; --_page: var(--pm-color-fg); --_flat: var(--pm-solid-raise, initial); `
  + '--_ring: var(--pm-ring-width, 2px) solid var(--pm-sf-ring, var(--pm-color-ring)); --pm-sf-neutral: var(--pm-color-neutral-soft); --pm-sf-soft-mix: 100%; --pm-sf-well: var(--pm-color-bg-muted); --pm-sf-subtle: var(--pm-color-bg-subtle); }';

export const UTILITY_GROUPS: UtilityGroup[] = [
  { id: 'padding', title: 'Padding', note: 'Steps of the spacing scale: `pm-p-4` all round, `pm-px-4` left and right, `pm-py-2` top and bottom, `pm-pt-`, `pm-pb-`, `pm-ps-` (start) and `pm-pe-` (end).',
    rules: [...scale('p', 'padding'), ...scale('px', 'padding-inline'), ...scale('py', 'padding-block'), ...scale('pt', 'padding-block-start'), ...scale('pb', 'padding-block-end'), ...scale('ps', 'padding-inline-start'), ...scale('pe', 'padding-inline-end')] },
  { id: 'margin', title: 'Margin', note: '`pm-mt-4`, `pm-mb-4`, `pm-ms-2` (start), `pm-me-2` (end), `pm-m-0`, and `pm-mx-auto` to centre a block. Prefer `pm-stack` and `pm-gap-*` for space between siblings.',
    rules: [...scale('mt', 'margin-block-start'), ...scale('mb', 'margin-block-end'), ...scale('ms', 'margin-inline-start'), ...scale('me', 'margin-inline-end'),
      ['.pm-m-0', 'margin: 0'], ['.pm-mx-auto', 'margin-inline: auto'], ['.pm-ms-auto', 'margin-inline-start: auto'], ['.pm-me-auto', 'margin-inline-end: auto'], ['.pm-mt-auto', 'margin-block-start: auto']] },
  { id: 'display', title: 'Display and visibility', note: '`pm-hide-phone`, `pm-hide-tablet` and `pm-hide-desktop` take a thing off one size of screen (under 40rem, 40 to 64rem, 64rem and up); `pm-show-phone` shows it on phones only.',
    rules: [['.pm-block', 'display: block'], ['.pm-inline-block', 'display: inline-block'], ['.pm-inline', 'display: inline'], ['.pm-flex', 'display: flex'], ['.pm-inline-flex', 'display: inline-flex'],
      ['.pm-d-grid', 'display: grid'], ['.pm-none', 'display: none'], ['.pm-invisible', 'visibility: hidden']],
    extra: '@media (width < 40rem) { .pm-hide-phone { display: none !important; } }\n  @media (40rem <= width < 64rem) { .pm-hide-tablet { display: none !important; } }\n  @media (width >= 64rem) { .pm-hide-desktop { display: none !important; } }\n  @media (width >= 40rem) { .pm-show-phone { display: none !important; } }' },
  { id: 'flex', title: 'Flex and grid', note: '`pm-row` and `pm-col` set the direction, `pm-wrap` lets items wrap, `pm-flex-1` shares the free space. `pm-cols-3` is a grid of three equal columns; `pm-span-2` and `pm-span-full` size an item. (Alignment and gaps: `pm-items-*`, `pm-justify-*`, `pm-gap-*`.)',
    rules: [['.pm-row', 'flex-direction: row'], ['.pm-col', 'flex-direction: column'], ['.pm-wrap', 'flex-wrap: wrap'], ['.pm-flex-nowrap', 'flex-wrap: nowrap'], ['.pm-flex-1', 'flex: 1 1 0; min-inline-size: 0'], ['.pm-flex-none', 'flex: none'],
      ...['start', 'center', 'end', 'stretch'].map((v): [string, string] => [`.pm-self-${v}`, `align-self: ${v === 'start' || v === 'end' ? `flex-${v}` : v}`]),
      ['.pm-place-center', 'place-items: center'], ['.pm-justify-start', 'justify-content: flex-start'], ['.pm-justify-around', 'justify-content: space-around'], ['.pm-justify-evenly', 'justify-content: space-evenly'],
      ...['1', '2', '3', '4', '5', '6', '12'].map((n): [string, string] => [`.pm-cols-${n}`, `display: grid; grid-template-columns: repeat(${n}, minmax(0, 1fr))`]),
      ...['2', '3', '4', '6'].map((n): [string, string] => [`.pm-span-${n}`, `grid-column: span ${n}`]), ['.pm-span-full', 'grid-column: 1 / -1'],
      ['.pm-order-first', 'order: -1'], ['.pm-order-last', 'order: 1']] },
  { id: 'size', title: 'Size', note: '`pm-w-full`, `pm-h-full`, `pm-h-screen` (the visible screen, also on phones), `pm-min-w-0` (lets a flex or grid child shrink), `pm-max-w-sm` to `pm-max-w-xl` and `pm-max-w-prose`, and fixed ratios.',
    rules: [['.pm-w-full', 'inline-size: 100%'], ['.pm-w-auto', 'inline-size: auto'], ['.pm-w-fit', 'inline-size: fit-content'], ['.pm-h-full', 'block-size: 100%'], ['.pm-h-screen', 'block-size: 100dvh'], ['.pm-min-h-screen', 'min-block-size: 100dvh'],
      ['.pm-min-w-0', 'min-inline-size: 0'], ['.pm-max-w-xs', 'max-inline-size: 20rem'], ['.pm-max-w-sm', 'max-inline-size: 24rem'], ['.pm-max-w-md', 'max-inline-size: 32rem'], ['.pm-max-w-lg', 'max-inline-size: 48rem'], ['.pm-max-w-xl', 'max-inline-size: 64rem'],
      ['.pm-max-w-prose', 'max-inline-size: 68ch'], ['.pm-ratio-square', 'aspect-ratio: 1'], ['.pm-ratio-video', 'aspect-ratio: 16 / 9'], ['.pm-ratio-photo', 'aspect-ratio: 4 / 3'], ['.pm-ratio-portrait', 'aspect-ratio: 3 / 4'],
      ['.pm-object-cover', 'object-fit: cover'], ['.pm-object-contain', 'object-fit: contain']] },
  { id: 'color', title: 'Background and border', note: 'Backgrounds of the theme (`pm-bg-canvas`, `-surface`, `-subtle`, `-muted`, `-inverse`), tinted ones (`pm-bg-accent`, `-success`, `-warning`, `-danger`, `-info`), each also in its solid colour (`pm-bg-accent-solid`), and hairline borders. Links, muted text and quiet buttons on a coloured ground take the colour of its text.',
    rules: [['.pm-bg-canvas', 'background-color: var(--pm-color-bg-canvas)'], ['.pm-bg-surface', 'background-color: var(--pm-color-bg-surface)'], ['.pm-bg-subtle', 'background-color: var(--pm-color-bg-subtle)'], ['.pm-bg-muted', 'background-color: var(--pm-color-bg-muted)'],
      ['.pm-bg-inverse', onSolid('var(--pm-color-bg-inverse)', 'var(--pm-color-fg-inverse)')],
      ...TONES.map((t): [string, string] => [`.pm-bg-${t}`, `background-color: var(--pm-color-${t}-soft); color: var(--pm-color-${t}-text-strong); --_link: currentColor; --_link-line: underline`]),
      ...TONES.map((t): [string, string] => [`.pm-bg-${t}-solid`, onSolid(`var(--pm-color-${t}-solid)`, `var(--pm-color-${t}-on-solid)`, `var(--pm-color-${t}-solid-hover)`)]),
      ['.pm-text-muted', 'color: var(--_ink, var(--pm-color-fg-muted))'], ['.pm-text-info', 'color: var(--pm-color-info-text)'],
      ['.pm-border', 'border: 1px solid var(--pm-color-border)'], ['.pm-border-strong', 'border: 1px solid var(--pm-color-border-strong)'], ['.pm-border-t', 'border-block-start: 1px solid var(--pm-color-border)'], ['.pm-border-b', 'border-block-end: 1px solid var(--pm-color-border)'],
      ['.pm-border-s', 'border-inline-start: 1px solid var(--pm-color-border)'], ['.pm-border-e', 'border-inline-end: 1px solid var(--pm-color-border)'], ['.pm-border-dashed', 'border-style: dashed'], ['.pm-border-0', 'border: 0'],
      ...TONES.map((t): [string, string] => [`.pm-border-${t}`, `border-color: var(--pm-color-${t}-border-strong)`])],
    extra: SOLID_GROUNDS },
  { id: 'shape', title: 'Corners and shadows', note: '`pm-rounded-sm` to `pm-rounded-2xl`, `pm-rounded-full`, `pm-rounded-none`, and the six elevations `pm-shadow-0` to `pm-shadow-5`. They follow the theme: a sharp theme stays sharp.',
    rules: [...['xs', 'sm', 'md', 'lg', 'xl', '2xl', 'full'].map((r): [string, string] => [`.pm-rounded-${r}`, `border-radius: var(--pm-radius-${r})`]), ['.pm-rounded-none', 'border-radius: 0'],
      ...['0', '1', '2', '3', '4', '5'].map((e): [string, string] => [`.pm-shadow-${e}`, `box-shadow: var(--pm-elevation-${e})`]), ['.pm-ring', 'outline: 2px solid var(--pm-color-ring); outline-offset: 2px'],
      ['.pm-opacity-50', 'opacity: 0.5'], ['.pm-opacity-70', 'opacity: 0.7']] },
  { id: 'position', title: 'Position and overflow', note: '`pm-relative`, `pm-absolute`, `pm-fixed`, `pm-inset-0`, the corners (`pm-top-0`, `pm-end-0`…), `pm-overflow-auto` and `-hidden`, a sideways snap lane (`pm-snap-x` with `pm-snap-start` or `pm-snap-center` on the items) and `pm-no-scrollbar`.',
    rules: [['.pm-relative', 'position: relative'], ['.pm-absolute', 'position: absolute'], ['.pm-fixed', 'position: fixed'], ['.pm-static', 'position: static'], ['.pm-inset-0', 'inset: 0'],
      ['.pm-top-0', 'inset-block-start: 0'], ['.pm-bottom-0', 'inset-block-end: 0'], ['.pm-start-0', 'inset-inline-start: 0'], ['.pm-end-0', 'inset-inline-end: 0'],
      ['.pm-z-0', 'z-index: 0'], ['.pm-z-1', 'z-index: 1'], ['.pm-z-10', 'z-index: 10'], ['.pm-isolate', 'isolation: isolate'],
      ['.pm-overflow-auto', 'overflow: auto'], ['.pm-overflow-hidden', 'overflow: hidden'], ['.pm-overflow-clip', 'overflow: clip'], ['.pm-overflow-y-auto', 'overflow-y: auto; overscroll-behavior: contain'],
      ['.pm-snap-x', 'display: flex; overflow-x: auto; scroll-snap-type: x mandatory; overscroll-behavior-x: contain'], ['.pm-snap-x > *', 'flex: none'], ['.pm-snap-start', 'scroll-snap-align: start'], ['.pm-snap-center', 'scroll-snap-align: center'],
      ['.pm-no-scrollbar', 'scrollbar-width: none']] },
  { id: 'safe-area', title: 'Safe areas', note: 'Padding that keeps content out from under a notch, rounded corners or the home indicator, on top of what you set with `--pm-pad`: `pm-safe-top`, `pm-safe-bottom`, `pm-safe-x`.',
    rules: [['.pm-safe-top', 'padding-block-start: calc(var(--pm-pad, 0px) + env(safe-area-inset-top, 0px))'], ['.pm-safe-bottom', 'padding-block-end: calc(var(--pm-pad, 0px) + env(safe-area-inset-bottom, 0px))'],
      ['.pm-safe-x', 'padding-inline: calc(var(--pm-pad, 0px) + env(safe-area-inset-left, 0px)) calc(var(--pm-pad, 0px) + env(safe-area-inset-right, 0px))']] },
  { id: 'interaction', title: 'Interaction', note: '`pm-pressable` sinks a little when pressed, `pm-hover-lift` rises under the pointer (not on touch screens, and not with reduced motion), `pm-pointer`, `pm-select-none`, `pm-events-none`.',
    rules: [['.pm-pointer', 'cursor: pointer'], ['.pm-select-none', 'user-select: none; -webkit-user-select: none'], ['.pm-select-all', 'user-select: all; -webkit-user-select: all'], ['.pm-events-none', 'pointer-events: none'],
      ['.pm-transition', 'transition: color var(--pm-duration-fast) var(--pm-ease-standard), background-color var(--pm-duration-fast) var(--pm-ease-standard), border-color var(--pm-duration-fast) var(--pm-ease-standard), box-shadow var(--pm-duration-fast) var(--pm-ease-standard), opacity var(--pm-duration-fast) var(--pm-ease-standard)']],
    extra: `@media (prefers-reduced-motion: no-preference) {
    .pm-pressable { transition: scale var(--pm-duration-fast) var(--pm-ease-standard); }
    .pm-pressable:active { scale: 0.97; }
    .pm-hover-lift { transition: translate var(--pm-duration-normal) var(--pm-ease-standard), box-shadow var(--pm-duration-normal) var(--pm-ease-standard); }
    @media (hover: hover) { .pm-hover-lift:hover { translate: 0 -2px; box-shadow: var(--pm-elevation-3); } }
  }` },
  { id: 'effects', title: 'Effects', note: 'Finishing touches for hero sections and cards: `pm-glow`, `pm-gradient-border`, `pm-shimmer` (a light sweeping over, for "new" or loading), `pm-glass`, `pm-spotlight` (a soft light; set `--pm-spot-x` and `--pm-spot-y` to follow the pointer), faded edges (`pm-fade-x`, `pm-fade-y`, `pm-fade-bottom`) and backdrops (`pm-dots`, `pm-grid-lines`).',
    rules: [['.pm-glow', 'box-shadow: 0 0 0 1px var(--pm-color-accent-border), 0 0.5rem 2.5rem -0.5rem color-mix(in oklab, var(--pm-color-accent-solid) 55%, transparent)'],
      ['.pm-gradient-border', 'border: 1px solid transparent; background: linear-gradient(var(--pm-color-bg-surface), var(--pm-color-bg-surface)) padding-box, linear-gradient(135deg, var(--pm-color-accent-solid), var(--pm-color-secondary-solid)) border-box'],
      ['.pm-glass', 'background-color: color-mix(in oklab, var(--pm-color-bg-surface) 70%, transparent); backdrop-filter: blur(12px) saturate(1.4); -webkit-backdrop-filter: blur(12px) saturate(1.4)'],
      ['.pm-spotlight', 'background-image: radial-gradient(circle at var(--pm-spot-x, 50%) var(--pm-spot-y, 0%), color-mix(in oklab, var(--pm-color-accent-solid) 18%, transparent), transparent var(--pm-spot-size, 60%))'],
      ['.pm-fade-x', 'mask-image: linear-gradient(to right, transparent, #000 var(--pm-fade, 10%), #000 calc(100% - var(--pm-fade, 10%)), transparent)'],
      ['.pm-fade-y', 'mask-image: linear-gradient(to bottom, transparent, #000 var(--pm-fade, 10%), #000 calc(100% - var(--pm-fade, 10%)), transparent)'],
      ['.pm-fade-bottom', 'mask-image: linear-gradient(to bottom, #000 calc(100% - var(--pm-fade, 30%)), transparent)'],
      ['.pm-dots', 'background-image: radial-gradient(color-mix(in oklab, var(--pm-color-fg) 16%, transparent) 1px, transparent 1px); background-size: var(--pm-pattern, 1.25rem) var(--pm-pattern, 1.25rem)'],
      ['.pm-grid-lines', 'background-image: linear-gradient(to right, var(--pm-color-border-subtle) 1px, transparent 1px), linear-gradient(to bottom, var(--pm-color-border-subtle) 1px, transparent 1px); background-size: var(--pm-pattern, 2.5rem) var(--pm-pattern, 2.5rem)'],
      ['.pm-shimmer', 'position: relative; overflow: hidden']],
    extra: `.pm-shimmer::after { content: ""; position: absolute; inset: 0; translate: -100% 0; background: linear-gradient(100deg, transparent 30%, color-mix(in oklab, var(--pm-color-bg-surface) 55%, transparent) 50%, transparent 70%); pointer-events: none; }
  @media (prefers-reduced-motion: no-preference) { .pm-shimmer::after { animation: pm-shimmer-sweep var(--pm-shimmer-time, 2.4s) var(--pm-ease-standard) infinite; } }
  @keyframes pm-shimmer-sweep { 60%, 100% { translate: 100% 0; } }
  @media (forced-colors: active) { .pm-glow, .pm-gradient-border { border: 1px solid CanvasText; box-shadow: none; background: Canvas; } }` },
];

/** The stylesheet. Utilities sit in the last layer, so they win over component styles without `!important`. */
export function utilityCss(): string {
  const body = UTILITY_GROUPS.map((g) => `  /* ---------- ${g.title} ---------- */\n${g.rules.map(([sel, decl]) => `  ${sel} { ${decl}; }`).join('\n')}${g.extra ? `\n  ${g.extra}` : ''}`).join('\n\n');
  return `/* Prismora utility classes (opt-in): import '@prismora/elements/css/utilities.css' after '@prismora/elements/css'. Generated by tools/utilities-css.ts. */\n@layer pm.utilities {\n${body}\n}\n`;
}

/** Every class name, for the docs and tests. */
export function utilityClasses(): string[] {
  const names = new Set<string>();
  for (const [, name = ''] of utilityCss().matchAll(/\.(pm-[a-z0-9-]+)/g)) names.add(name);
  return [...names].sort();
}
