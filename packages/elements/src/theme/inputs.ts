/**
 * The settings of single elements and layouts: every custom property an app may set to change one part (a dialog's
 * width, a list's height, the docs layout's columns) or that an element publishes for others to read (a tab bar's
 * height, a slider's value). The theme-wide parameters (corners, space, type, shadows…) are params.ts.
 *
 * Each is read, never declared: the CSS that reads it carries what applies when it is not set, so it can be set
 * on the page, a section or the element itself, and the nearest one wins. A component never sets one to a value of
 * its own (test/css/ratchet.test.ts); a size or a context changes a private property the setting still wins over.
 *
 * From this table come the types of `pmStyle()` and of a `style` object (a value of the wrong kind does not compile),
 * the registration of the typed ones (`@property`, css/dist/properties.css), the docs, and a test that every
 * fallback in the CSS is a default written here (test/theme/inputs.test.ts): one source, no drift.
 */

/** What a setting holds: the `@property` syntax for the ones a browser can type, `*` for any value. */
export type InputSyntax =
  | '<length>' | '<length-percentage>' | '<percentage>' | '<number>' | '<integer>' | '<time>' | '<color>' | '<image>'
  | '<string>' | '*';

export interface Input {
  token: `--pm-${string}`;
  syntax: InputSyntax;
  /**
   * What applies when it is not set: one CSS value, or one per context (a rail is 5rem, icons 4rem), each written
   * in the CSS as the fallback of a `var()` that reads it.
   */
  default: string | readonly string[];
  /** The elements, classes or layouts that read it. */
  for: string;
  /** `setting`: an app chooses it. `published`: an element writes it for others to read (a tab bar's height). */
  kind: 'setting' | 'published';
  /**
   * False for a layout's own spacing and widths: set on one stack or grid, it stays there and does not reach the
   * stacks and grids nested inside it (registered with `inherits: false`). True when left out.
   */
  inherits?: false;
  /** One sentence for docs and hints. */
  about: string;
}

const s = <T extends `--pm-${string}`, S extends InputSyntax>(token: T, syntax: S, def: string | readonly string[], on: string, about: string) =>
  ({ token, syntax, default: def, for: on, kind: 'setting', about }) as const;
const pub = <T extends `--pm-${string}`, S extends InputSyntax>(token: T, syntax: S, def: string | readonly string[], on: string, about: string) =>
  ({ token, syntax, default: def, for: on, kind: 'published', about }) as const;

/** Every setting of an element or a layout, by the custom property it is. */
export const INPUTS = [
  // Every element
  s('--pm-corner-shape', '*', ['round', 'var(--pm-corner-control, round)'], 'every element', 'The shape of every corner (a corner-shape value: round, squircle, bevel…). Circles stay circles. A browser without corner-shape draws round corners.'),
  s('--pm-corner-control', '*', 'round', '.pm-button, .pm-input, .pm-select, .pm-search-trigger', 'The older name of --pm-corner-shape, for these controls. Read until 0.18.'),
  // App shell
  s('--pm-app-bar-bg', '<color>', 'var(--pm-sf-region-bg)', 'pm-app-bar', "The app bar's background."),
  s('--pm-app-side', '<length>', '16rem', 'pm-app', 'The width of the side navigation.'),
  s('--pm-app-side-bg', '<color>', 'var(--pm-sf-region-bg)', 'pm-app', "The side navigation's background."),
  s('--pm-app-rail', '<length>', ['4rem', '5rem'], 'pm-app', 'The width of a side navigation drawn as icons (4rem) or as a rail with labels (5rem).'),
  s('--pm-app-detail', '<length>', '24rem', 'pm-app', 'The width of the detail pane beside the content.'),
  s('--pm-nav-distance', '<percentage>', '28%', 'html[data-pm-nav]', 'How far a page pushed in or popped out slides, as a share of the screen.'),
  pub('--pm-app-bar-height', '<length>', '3.5rem', 'pm-app', 'The height of the bar at the top of the shell (the bar publishes it), so what the page scrolls to stops below it.'),
  pub('--pm-bottom-inset', '<length>', ['0px', '4.5rem', '4.75rem'], 'pm-app, .pm-fab, .pm-toast, .pm-action-bar', "The height of a bar fixed to the bottom of the screen (a tab bar publishes it), so floating parts stay above it; a tab bar's own height when one is shown and has not published it."),
  pub('--pm-keyboard-inset', '<length>', '0px', '.pm-action-bar, pm-app', "The height of the on-screen keyboard, so a bar at the bottom stays above it."),
  // Docs and marketing layouts
  s('--pm-docs-measure', '<length>', '48rem', '.pm-docs', "The article's greatest width."),
  s('--pm-docs-nav-width', '<length>', '15rem', '.pm-docs', 'The width of the page list column.'),
  s('--pm-docs-toc-width', '<length>', '13rem', '.pm-docs', 'The width of the "On this page" column.'),
  s('--pm-docs-top', '<length>', '5rem', '.pm-docs', 'Where the columns stick, under a sticky header.'),
  s('--pm-header-height', '<length>', '4rem', '.pm-shell', "The site header's height."),
  s('--pm-hero-columns', '*', 'minmax(0, 1fr) minmax(0, 1fr)', '.pm-hero', "The hero's columns (a grid-template-columns value)."),
  s('--pm-hero-offset', '<length>', '9rem', '.pm-hero', 'How far the hero starts below the top of the page.'),
  s('--pm-features-min', '<length>', '16rem', '.pm-features', 'The narrowest a feature card gets before the row wraps.'),
  s('--pm-points-min', '<length>', '10rem', '.pm-site-points', 'The narrowest a point gets before the row wraps.'),
  s('--pm-points-columns', '<integer>', ['1', '2', '3', '4'], '.pm-site-points', 'How many columns the points take at most (each width class has its own).'),
  s('--pm-stats-min', '<length>', '10rem', '.pm-stats', 'The narrowest a figure gets before the row wraps.'),
  s('--pm-steps-min', '<length>', '14rem', '.pm-site-steps', 'The narrowest a step gets before the row wraps.'),
  s('--pm-page-progress-end', '<color>', 'var(--pm-color-accent-solid)', '.pm-page-progress', "The colour the reading progress bar ends in."),
  s('--pm-page-progress-size', '<length>', '3px', '.pm-page-progress', "The reading progress bar's thickness."),
  pub('--pm-progress', '<number>', '0', '.pm-page-progress', 'How far the page has been read, from 0 to 1.'),
  pub('--pm-progress-visible', '<number>', 'clamp(0, calc(var(--pm-progress, 0) * 1000), 1)', '.pm-page-progress', 'Whether the progress bar shows (1) or not (0); by default once reading has started.'),
  // Layout primitives: a layout's own settings stay on it (inherits: false)
  { ...s('--pm-gap', '<length>', ['var(--pm-space-4)', 'var(--pm-space-2)', 'var(--pm-space-3)', 'var(--pm-space-6)', 'var(--pm-space-8)', 'var(--pm-space-10)'], '.pm-stack, .pm-cluster, .pm-split, .pm-switcher, .pm-grid, .pm-scroll-x, sections', 'The space between the parts of a layout (each layout has its own default: a cluster\'s is small, a section\'s large).'), inherits: false },
  { ...s('--pm-grid-min', '<length>', '16rem', '.pm-grid[data-fit]', 'The narrowest a column of a fitting grid gets before it wraps (data-min picks a step).'), inherits: false },
  { ...s('--pm-side', '<length>', '18rem', '.pm-split', 'The width of the side part of a sidebar layout.'), inherits: false },
  s('--pm-master', '<length>', '22rem', '.pm-master-detail', 'The width of the list in a list-and-detail layout.'),
  { ...s('--pm-col', '<length-percentage>', 'min(85%, 18rem)', '.pm-scroll-x', 'The width of each item in a row that scrolls.'), inherits: false },
  s('--pm-narrow-item', '<percentage>', '82%', '.pm-grid, .pm-features', 'How wide an item is on a narrow screen, as a share of it.'),
  s('--pm-field-min', '<length>', '11rem', '.pm-field-row', 'The narrowest a field in a row gets before the row wraps.'),
  { ...s('--pm-split-min', '<length-percentage>', '55%', '.pm-split', 'The narrowest the main part of a split layout gets.'), inherits: false },
  { ...s('--pm-split-align', '*', 'flex-start', '.pm-split', 'How the parts of a split layout line up (an align-items value).'), inherits: false },
  { ...s('--pm-switch-at', '<length>', '40rem', '.pm-switcher', 'The width under which a row becomes a column.'), inherits: false },
  s('--pm-pane-inset', '<length>', 'var(--pm-space-2)', '.pm-pane', 'The space around a floating pane.'),
  s('--pm-pane-offset', '<length>', 'var(--_pane, 11rem)', '.pm-pane', 'How far a pane sits from the start of the screen.'),
  s('--pm-sticky-top', '<length>', 'var(--pm-space-6)', '.pm-sticky', 'Where a sticky part stops, from the top.'),
  s('--pm-parallax', '<length>', '40px', '[data-parallax]', 'How far a parallax layer moves as the page scrolls.'),
  s('--pm-brand-mark', '<length>', '1.65em', '.pm-brand', "The brand mark's size, against the brand's text."),
  s('--pm-gradient-sweep-duration', '<time>', '8s', '.pm-gradient-text[data-motion="sweep"]', 'How long one sweep of an animated gradient takes.'),
  s('--pm-choice-min', '<length>', '9rem', '.pm-choice-grid (pm-choice)', 'The narrowest a choice card gets before the row wraps.'),
  // Overlays
  s('--pm-dialog-width', '<length>', '32rem', '.pm-dialog', "A dialog's width (sizes sm and lg are 0.75 and 1.5 times it)."),
  s('--pm-dialog-backdrop', '<color>', 'var(--pm-color-overlay)', '.pm-dialog', 'The colour over the page behind it (`transparent` keeps the page clear).'),
  s('--pm-dialog-backdrop-filter', '*', 'blur(var(--pm-blur-sm))', '.pm-dialog', 'The filter on the page behind it (a backdrop-filter value; `none` keeps the page sharp).'),
  s('--pm-sheet-top', '<length>', '1.75rem', '.pm-dialog[data-sheet], .pm-sheet', 'The room a sheet leaves at the top of the screen.'),
  s('--pm-drawer-size', '<length>', '24rem', '.pm-drawer', 'The width of a drawer from the start or end that has no `size`.'),
  s('--pm-drawer-max-size', '<length>', '85dvh', '.pm-drawer', 'The tallest a drawer from the top or bottom grows; below that it is as tall as its content.'),
  s('--pm-command-width', '<length>', '36rem', 'pm-command', "The command palette's width."),
  s('--pm-command-top', '<length>', 'min(15vh, 8rem)', 'pm-command', 'How far below the top of the screen the command palette opens.'),
  s('--pm-command-list-height', '<length>', ['var(--pm-listbox-max, 22rem)', '60dvh'], 'pm-command', "How tall the palette's results grow before they scroll (60dvh on a phone)."),
  s('--pm-command-image-radius', '<length-percentage>', '50%', 'pm-command', "The corner of a result's picture (a circle by default)."),
  s('--pm-crop-width', '<length>', '32rem', '.pm-crop (pm-file-upload)', 'The width of the dialog that crops a picture.'),
  s('--pm-toast-offset', '<length>', '0px', '.pm-toast', 'Extra room between the toasts and the edge of the screen.'),
  // Transitions (a part that enters and leaves)
  s('--pm-transition-duration', '<time>', ['var(--_t-fade)', 'var(--_t-span)'], '.pm-dialog, .pm-drawer, .pm-popover, .pm-menu, .pm-tooltip, .pm-toast, .pm-banner, .pm-select, [data-transition]', 'How long a part takes to enter (a fade by default, a move for a part that travels).'),
  s('--pm-transition-easing', '*', ['var(--pm-ease-standard)', 'var(--pm-ease-emphasized, var(--pm-ease-decelerate))', 'var(--pm-ease-decelerate)', 'var(--pm-ease-spring)', 'var(--pm-ease-accelerate)'], '[data-transition], .pm-drawer, .pm-sheet, .pm-accordion', 'The easing a part enters with (an easing function).'),
  s('--pm-transition-origin', '*', ['var(--_t-origin, center)', 'var(--_t-origin, top)'], '.pm-overlay, .pm-listbox, pm-select', 'Where a part grows from as it enters (a transform-origin value).'),
  s('--pm-exit-duration', '<time>', ['var(--pm-transition-duration, var(--_t-fade))', 'var(--pm-transition-duration, var(--_t-span))'], '.pm-dialog, .pm-drawer, .pm-popover, .pm-menu, .pm-tooltip, .pm-toast, .pm-banner, .pm-select, [data-transition]', 'How long a part takes to leave; as it entered when not set.'),
  s('--pm-exit-easing', '*', ['var(--pm-transition-easing, var(--pm-ease-accelerate))', 'var(--pm-transition-easing, var(--pm-ease-standard))'], '.pm-dialog, .pm-drawer, .pm-popover, .pm-menu, .pm-tooltip, .pm-toast, .pm-banner, .pm-select, [data-transition]', 'The easing a part leaves with.'),
  s('--pm-exit-distance', '<length>', 'var(--pm-enter-distance, 0.5rem)', '.pm-dialog, .pm-drawer, .pm-popover, .pm-menu, .pm-tooltip, .pm-toast, .pm-banner, .pm-select, [data-transition]', 'How far a part moves as it leaves; as far as it came when not set.'),
  s('--pm-exit-scale', '<number>', 'var(--pm-enter-scale, 0.95)', '.pm-dialog, .pm-drawer, .pm-popover, .pm-menu, .pm-tooltip, .pm-toast, .pm-banner, .pm-select, [data-transition]', 'The scale a part shrinks to as it leaves.'),
  // Controls
  s('--pm-check-size', '<length>', '1.125rem', '.pm-checkbox, .pm-radio', 'The size of a checkbox or radio (sizes scale it).'),
  s('--pm-switch-width', '<length>', '2.5rem', '.pm-switch', "A switch's width (sizes scale it)."),
  s('--pm-switch-height', '<length>', '1.4rem', '.pm-switch', "A switch's height (sizes scale it)."),
  s('--pm-check-mask', '<image>', ['var(--_check-mask)', 'var(--_tick)'], '.pm-checkbox, tree pickers, selects, menus, tags', 'The tick of a checked box, a chosen option or a pressed tag (an image used as a mask).'),
  s('--pm-dash-mask', '<image>', 'var(--_dash-mask)', '.pm-checkbox, tree pickers (pm-tree-select, pm-cascader)', 'The dash drawn in a box that is partly checked.'),
  s('--pm-chevron', '<image>', 'var(--_chevron)', '.pm-select, .pm-data-table, details', 'The arrow of a select and of a summary (an image used as a mask).'),
  s('--pm-icon-alert', '<image>', 'var(--_icon-alert)', '.pm-field', 'The icon beside a field\'s error.'),
  s('--pm-slider-thumb', '<length>', '1.125rem', '.pm-slider, .pm-range (pm-range-slider)', "The size of a slider's thumbs (sizes scale it)."),
  pub('--pm-value', '<length-percentage>', ['50%', '0'], '.pm-slider, .pm-meter', "Where a slider's thumb or a meter's fill is (the element writes it from its value)."),
  s('--pm-listbox-max', '<length>', ['18rem', '20rem', '16rem', '22rem'], '.pm-listbox (pm-select, pm-combobox, pm-command, pm-cascader, pm-block-editor)', 'How tall a list of options grows before it scrolls (each kind of list has its own default).'),
  s('--pm-inline-edit-width', '<length>', '16rem', 'pm-inline-edit', 'The width of the field an inline edit opens.'),
  s('--pm-filter-min', '<length>', '26rem', '.pm-filter-group (pm-filter-bar)', 'The width under which a filter bar folds its filters away.'),
  s('--pm-rating-color', '<color>', 'var(--pm-color-warning-mark, var(--pm-color-warning-text))', '.pm-rating-star', 'The colour of a filled star.'),
  // Content
  s('--pm-breadcrumb-separator', '<string>', '"/"', '.pm-breadcrumb', 'What stands between the steps of a breadcrumb.'),
  s('--pm-divider-space', '<length>', ['var(--pm-space-4)', 'var(--pm-space-3)'], 'pm-divider', 'The space on each side of a divider (less for a vertical one).'),
  s('--pm-dl-columns', '<integer>', '1', '.pm-dl (pm-description-list)', 'How many columns of pairs a description list takes.'),
  s('--pm-dl-label', '<length>', '11rem', '.pm-dl (pm-description-list)', 'The width of the labels of a description list.'),
  s('--pm-lines', '<integer>', '2', '.pm-line-clamp', 'How many lines a clamped text shows.'),
  s('--pm-image-fit', '*', 'cover', '.pm-image', 'How a picture fills its frame (an object-fit value).'),
  s('--pm-ratio', '*', ['16 / 9', 'auto'], '.pm-image, .pm-media', 'The shape of a frame (an aspect-ratio value).'),
  s('--pm-compare-radius', '<length>', 'min(var(--pm-radius-surface), var(--pm-space-12))', 'pm-compare', 'The corner of a before-and-after comparison.'),
  s('--pm-zoom-bg', '<color>', 'transparent', 'pm-zoom', 'The colour behind a zoomed picture.'),
  s('--pm-qr-fg', '<color>', '#000', '.pm-qr (pm-qr-code)', 'The colour of a QR code\'s dots (dark on light reads best).'),
  s('--pm-qr-bg', '<color>', '#fff', '.pm-qr (pm-qr-code)', 'The colour behind a QR code\'s dots.'),
  s('--pm-tree-indent', '<length>', '1.25rem', 'pm-tree', 'How far each level of a tree is indented.'),
  s('--pm-sparkline-width', '<length>', '6rem', '.pm-sparkline', "A sparkline's width."),
  s('--pm-sparkline-height', '<length>', '1.75rem', '.pm-sparkline', "A sparkline's height."),
  // Scrolling parts
  s('--pm-scroll-height', '<length>', '20rem', 'pm-scroll-area', 'How tall the box grows before it scrolls.'),
  s('--pm-scroll-fade', '<length>', '1.5rem', 'pm-scroll-area', 'How far the fade at a scrolled edge reaches.'),
  s('--pm-scroll-shadow', '<length>', '0.75rem', '.pm-scroll-edge (pm-scroll-area)', 'How far the shadow at a scrolled edge reaches.'),
  s('--pm-sticky-bg', '<color>', 'var(--pm-sf-opaque)', '.pm-sticky', 'The background of a bar that sticks.'),
  s('--pm-sticky-offset', '<length>', '0', '.pm-sticky', 'Where a bar sticks, from the top.'),
  s('--pm-data-table-max-height', '*', 'none', '.pm-table-scroll (pm-data-table)', 'How tall a data table grows before it scrolls (none: as tall as its rows).'),
  s('--pm-table-max-height', '*', 'var(--pm-data-table-max-height, none)', '.pm-table', 'How tall a table grows before it scrolls.'),
  s('--pm-dt-detail-width', '<length>', '100cqi', '.pm-dt-detail-body (pm-data-table)', "The width of a row's detail panel."),
  s('--pm-carousel-per-view', '<number>', '1', 'pm-carousel', 'How many slides show at once.'),
  s('--pm-carousel-gap', '<length>', 'var(--pm-space-4)', 'pm-carousel', 'The space between slides.'),
  s('--pm-marquee-duration', '<time>', '30s', '.pm-marquee', 'How long one pass of a marquee takes.'),
  s('--pm-marquee-gap', '<length>', 'var(--pm-space-8)', '.pm-marquee, .pm-marquee-view', 'The space between the items of a marquee.'),
  s('--pm-marquee-size', '<length>', '16rem', '.pm-marquee-view', 'The height of a vertical marquee.'),
  s('--pm-marquee-fade', '<percentage>', '10%', '.pm-marquee-view', 'How far the fade at each end reaches, as a share of the width.'),
  s('--pm-marquee-room', '<length>', 'max(var(--pm-space-4), var(--pm-sf-room, 0px))', '.pm-marquee-view', 'The room above and below the items.'),
  s('--pm-kanban-column', '<length>', '17rem', 'pm-kanban', "A board column's width before the columns share what room is left."),
  s('--pm-kanban-column-max', '<length>', '24rem', 'pm-kanban', 'The widest a board column gets.'),
  s('--pm-kanban-height', '*', 'none', 'pm-kanban', "How tall a column's list of cards grows before it scrolls (none: as tall as its cards)."),
  // Editors
  s('--pm-editor-min', '<length>', '8rem', 'pm-editor', 'The least height of a text editor.'),
  s('--pm-editor-max', '<length>', '24rem', 'pm-editor', 'How tall a text editor grows before it scrolls.'),
  s('--pm-block-editor-min', '<length>', '16rem', '.pm-be-doc (pm-block-editor)', 'The least height of a block editor.'),
  s('--pm-block-editor-max', '*', 'none', '.pm-be-doc (pm-block-editor)', 'How tall a block editor grows before it scrolls (none: it grows).'),
  s('--pm-block-editor-sticky', '<length>', '0', '.pm-be-toolbar (pm-block-editor)', "Where the block editor's toolbar sticks, from the top."),
] as const;

export type InputEntry = (typeof INPUTS)[number];
/** `--pm-dialog-width`, `--pm-listbox-max`… */
export type InputToken = InputEntry['token'];
