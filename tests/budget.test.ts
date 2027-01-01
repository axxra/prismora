/** Performance budgets (gzip). Raise a budget only deliberately, in the same change that needs it. */
import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

const gz = (p: string) => Bun.gzipSync(readFileSync(join(import.meta.dir, '..', p))).length / 1024;

// "All" bundles grow with the component count (see TAGS in registry.ts); apps that import per component ship
// foundation.css + only what they use (see tests/treeshake.test.ts for per-import budgets).
// Adaptive phone layouts (bottom sheets, stacked tables, tab bar, toast positions) add ~1.5 KB; the advanced data table
// (frozen columns, filters, grouping, merging, editing, export) ~4 KB of CSS and ~10 KB of JS.
// 0.2.0: source comments no longer ship in the CSS or in the elements' stylesheet strings (about -6 KB CSS and -7.7 KB
// JS), so the CSS budgets were lowered to the new sizes. In the same release the app shell (pm-app, pm-app-bar, nav rail,
// top row and "More" tab, action bar) added about 2.4 KB of CSS and 6.4 KB of JS, and the native helpers and page
// transitions on window.Prismora 1.4 KB, so the JS budget rose by 0.5 KB.
// + page blocks and layout helpers for templates (page, page header, filter bar, section, bento, master-detail,
// centred page, state regions, gap and alignment classes; layout.css, page-only) ≈ 0.7 KB.
// 0.17.0, every file: one look for what parts of every element do (pointed at, pressed, on, chosen, off, in focus), with a
// form for forced colours, more contrast and paper, written once as recipes and carried by each sheet that draws such a
// part; parameters set in `style`; the room beside a notch. The elements also keep what was typed, how long an error counts
// and what a form's reset gives back, tell a screen reader what changed, and can be drawn on a server. Measured before and
// after: base 3.9 to 4.8, layout 3.5 to 3.6, foundation-core 8.3 to 9.3, foundation 16.5 to 18, theme 8.3 to 8.6, prismora
// 57.1 to 61.7, core 48.8 to 53.1, utilities 3.1 to 3.3, the standalone file 261.5 to 292.5, theme/browser 3.9 to 4.5.
// Unreleased, every file with the reset in it, +5.2: an element with a height of its own holds it before its script runs
// (css/src/held.css), so a page does not jump when its elements start (tests/layout-shift.test.ts). 2.7 of it are a usual
// height for each element. 2.5 make it the height that the element will have: in every size and density, with the
// parameters of a theme, on a phone and with a text of several lines (tests/basics.test.ts). Measured before and after:
// base 4.8 to 10, foundation-core 9.3 to 14.5, foundation 18 to 23.2, prismora 61.7 to 67.3, core 53.1 to 58.7; 0.3 of
// the last two are the app shell, laid out as its attributes say (components/app.css). The standalone file 292.5
// to 293.8: content that an app adds later, the caret, the focus and the styles in an app's own shadow root, arrows that
// turn with the line, and a picture that the crop step cannot open.
// Unreleased, the two bundles +0.1: a list no higher than the room beside its field, a long choice on one line, marked words
// in forced colours, segmented controls and toggles in all five sizes, a plan on paper. Measured before and after: prismora
// 64.54 to 64.64, core 55.93 to 56.03. The standalone file 293.6 to 295.4: times and dates in the ways that people, languages
// and databases write them, the words of a countdown, settings that cannot be used, and what a combobox's server answers.
// Unreleased, +0.1 where the reset is and +0.3 for the standalone file: a theme switch and the toggles of a group hold the box
// of their size before their script, the part of the day is read in every language, and a combobox waits for the answer to
// what was entered. Measured before and after: prismora 64.64 to 64.70, core 56.03 to 56.09, standalone 295.4 to 295.7.
// Unreleased, the layers and the navigation, +0.1 of CSS: a menu longer than the screen scrolls, so does a long row of
// links, a tour and a tooltip have an edge in forced colours, a link stops between the bars of an app, and what floats
// over a page is not printed. Measured before and after: layout 3.61 to 3.65, foundation-core 12.04 to 12.07, foundation
// 20.73 to 20.76, prismora 64.54 to 64.64, core 55.93 to 56.03. The standalone file 293.6 to 297.7: a dialog is asked
// before each close and closes with its page, the focus goes back out of every layer, tabs, steps and entries of a
// navigation that come later are followed, and a screen reader hears what came of a press. 297.7 to 298.0: a dialog knows
// the address that the app writes for it, and is not asked while a router takes a step back.
// Unreleased, text fields and fields for numbers: a textarea holds the place of its own `rows` and `max-rows`, and dots have
// the colour that stands out. Measured before and after: foundation-core 12 to 12.1, foundation 20.7 to 20.8, prismora 64.5
// to 64.6, core 55.9 to 56. The standalone file 293.7 to 295.9: a field's name from its `<label>`, what a form says of a
// save that fails, digits and keys of other keyboards, a caret that keeps its place in a mask, a press on the range slider's
// track, and what a screen reader hears of uploads and signatures.
// Then: base 7.5 to 7.6, the lines of a textarea are higher on a touch screen and when it is large. The standalone file
// 295.9 to 296.5: a name from `aria-labelledby`, errors in every shape that servers send, a focus that stays with a person
// who has gone on, and a mask that keeps the part of a longer text that counts.
// Unreleased, the same files, +0.1 each: code is read from left to right on a page of any direction, also before a code block
// has drawn itself (base.css, reset.css). In bytes: base 7702 to 7741, foundation-core 12329 to 12367, foundation 21222 to
// 21263, and with what the elements' sheets got (bars and legends on paper, rows of dots that wrap) prismora 66088 to 66155
// and core 57272 to 57339. Shorter forms were tried first: 24 bytes. The standalone file 293.7 to 297: a chart measures its
// labels (+1.3), an answer of an assistant grows in place (+1.2), both editors (+0.5), images, avatars and moving text (+0.4).
// 297 to 297.6: a chart measures again when a web font has come and tells close values apart in its table, and a conversation
// leaves the end with the first step up (+0.4 together); both editors, the zoom view and the Pause button (+0.1).
// Unreleased, all the parts above in one tree: base 10.1, foundation-core 14.7, foundation 23.4, prismora 68, core 59.5, the
// standalone file 311.5. (Each part was measured without the others.) To 311.6: a message gives the focus back to a list
// that takes it for the moment only, and close() waits for a close that runs already. To 311.9: a composer keeps its text with the page,
// a form reads the errors of a response, a submenu stays open under a click.
// 0.19.0, all its parts in one tree: base 10.1 to 10.2, layout 3.6 to 3.7, foundation-core 14.7 to 14.8, foundation 23.4 to
// 23.6, theme 8.6 to 8.7, prismora 68 to 69.3, core 59.5 to 60.6: shadows keep their room in what clips them, long words and
// labels break or end inside their element, panels stay on a small screen, and focus rings are seen whole. The standalone file
// 311.6 to 316.6: that, both editors (+1, below), what changes after the first draw, a number that is none, double clicks,
// a key that is held.
// Unreleased: foundation-core 14.8 to 14.9 and the standalone file 317.7 to 319.3 (prismora.css and core.css 0.6 more), for states that were missing: rows and
// handles glide, a linked button and a sortable row answer the mouse, a ring is straight where its part meets a neighbour.
// Whatever acts on a press looks pressed, and a button in a row or on a grey bar has a fill that is seen there. What is on answers as what is off does. Unpacked the style sheets are as large as before.
// The standalone file 316.7 to 317.7: values in table templates, sizes in styles, drops and code are read in full.
// 0.23.0: base 10.2 to 10.3, foundation-core 14.9 to 15, foundation 24.1 to 24.2, prismora 70.7 to 71.3, core 61.5 to 62.1, the standalone
// file 319.4 to 320.4: a press counts to the last pixel of what gives under it (in Firefox too), a button stays pressed while its menu is open, what
// opens from inside a blurred piece is solid, a select opens under its field, and what is pressed in the dark goes in on every part alike.
// The standalone file 320.6 to 320.9 (Unreleased): what has `autofocus` in a dialog, a drawer, a popover or a detail pane gets the
// focus (focused.ts), and the rest of a press of Enter or Space goes nowhere when the focus has moved (input-modality.ts).
// The standalone file 320.4 to 320.6: the figures of a row stand on one line, whichever note breaks, and the focus finds its way back from
// a dialog that opened while another closed.
const BUDGETS: [file: string, kb: number][] = [
  // + page layout for templates (split, switcher, scroll lanes, app shell; layout.css, page-only) ≈ 0.8 KB.
  // + app-shell drawer for phones in responsive web (popover sidebar + menu button) ≈ 0.2 KB.
  // +0.1: .pm-pane (a screen-height column with a scrolling body, for chat threads), and the split and switcher widths read from the container
  // +0.1: overlay tags (dialog, drawer, menu, popover, tooltip, command) are hidden until defined, so their content never flashes in the page
  // +0.6 (0.2.0): style controls, the same rule as theme.css below (the foundation holds the theme)
  // +0.4 (0.2.0): the surface contract, the same rule as theme.css below
  // +0.2 (0.2.1): surface tokens for engraved lines, chart tracks and status bezels (--pm-sf-groove, --pm-sf-mark-track,
  // --pm-sf-bezel), and the crisp neumorphic hover rim.
  // +0.1 (0.2.1): the modal shadow token (--pm-sf-modal-shadow) and the recolour rules a theme switch uses (no
  // transitions and no named view-transition groups while the page is captured).
  // +0.1 (0.2.1, light glass and narrow tables): glass's own muted text, a theme's fixed colour scheme, the narrow data
  // table (rows first: sort and filter behind a toolbar button, labelled filters), the pin separator text and the
  // number-input press.
  // +0.6 (0.6.0, 2026-12-10): boxes for pm-button, pm-theme-switch, pm-segmented and pm-code-block's bar before they are
  // defined, and pm-fab hidden until then, so nothing moves when the elements start.
  // +0.1 (0.6.0, 2026-12-10): form fields (input, select, combobox, colour, date, time, number, phone) hold their label and
  // control height before they are defined, and a select's options stay hidden until then.
  // +0.4 (0.9.0, 2026-12-11): the page layout's rules for phones in native mode on pages without the app shell (a
  // .pm-action-bar fixed to the bottom edge with the page ending above it, data-lane, .pm-step-header) and its print
  // rules (the shell prints its content only, data-print="hide", cards are not split), all in layout.css. Measured:
  // 13.22 KB on 0.8.0, 13.65 with them.
  // +0.1 (Unreleased): pm-tabs before it is defined, its tabs in a row and every panel shown (reset.css). Measured:
  // 13.65 KB before, 13.76 with it.
  // +1.5 (Unreleased): the site and docs patterns (sections, split, points, features, steps, logos, stats, hero,
  // announcement, shell command, facts, docs layout, pager, table of contents) +0.5; corners, space, type, icons and
  // motion as parameters that every part reads by role +0.5; the motion vocabulary (state, press, enter, indicator,
  // expand) +0.7; the transition choices moved to their own sheet (components/transition.css), so they are not here.
  // Then the focus ring as a parameter (its width and gap, one rule) and the page-level helpers moved here from the
  // utilities every element carries. Measured: 13.77 KB before, 15.34 with them.
  // +0.3 (Unreleased): the keyframes more than one sheet uses (spin, the page change's) live in motion.css, part of the
  // foundation, so a page with only the foundation animates. Measured: 15.5 KB.
  // +0.2 (Unreleased): commands as code blocks, choice cards with panels, illustrated card media, the section
  // rhythm, Shiki's CSS-variables theme, list resets on grids and code above a card's link. Measured: 15.53 KB on
  // af7da4b5 (already over the old budget), 15.63 with them.
  // +0.7 (Unreleased): the theme's current-item mark and quiet tone (written once for every tone), the ring room,
  // touch-size links and chip rows, the script focus rule, a heading link that stays in its column and the theme
  // switch and segmented stand-ins at their touch size. Measured: 16.37 KB with them.
  // +0.1 (Unreleased): a grid of cards leaves no row half empty where its cards pair up, a text or a field in a row keeps
  // some room before the row wraps, a pane's body scrolls, and a word wider than its box breaks (layout.css, base.css).
  // Measured: 16.36 KB before, 16.47 with them.
  ['packages/elements/css/dist/base.css', 10.3],
  ['packages/elements/css/dist/base-classes.css', 3.1], // The part of base.css for a page without elements, new with 0.25.0.
  ['packages/elements/css/dist/layout.css', 3.8], // 3.75 to 3.76 KB: the action of a tree's row is no entrance on scroll.
  ['packages/elements/css/dist/foundation-core.css', 15], // 8.27 KiB with a theme supplied separately.
  // +0.1 (Unreleased): a layer of its own for a text, and its space between the parts. Measured: 24.1 KB with it.
  ['packages/elements/css/dist/foundation.css', 24.2], // -0.2 (Unreleased): Lightning CSS minifies what ships. +0.2 (0.5.0): layout and fluid-size tokens // + text-size scale; typography (prose + text utilities ≈ 2.2 KB, font pairings ≈ 0.4 KB)
  // +0.4 KB (0.2.0): style controls. Shadows, glass, gradient and neumorphic surfaces are no longer fixed values: each
  // is worked out from the light direction, shadow depth, softness, strength and colour, and the surface's own
  // controls (packages/elements/src/theme/controls.ts), and worked out again wherever a surface is set.
  // +0.7 KB (0.2.0): the surface contract. Every surface now says what a well, a neutral fill, an inner panel, an
  // opaque (sticky) layer and a raised control are made of (packages/elements/src/theme/surfaces.ts), so components read one
  // token on all six surfaces and no component carries a rule per surface any more.
  // +0.2 (0.2.1): joined pieces, chart marks and tracks on neumorphic (--pm-sf-joined-shadow, --pm-sf-mark-filter,
  // --pm-sf-track-min), and color-scheme set only on :root so a scoped theme follows the page's mode.
  // +0.1 (0.2.1): --pm-sf-modal-shadow, so a dialog or sheet keeps a lit rim on neumorphic instead of a glow.
  // +0.2 (0.5.0): layout width, gutter, section-space and root-size tokens (fluid sizes for large screens).
  // +0.1 (0.6.0): --pm-sf-reach and --pm-sf-raise-reach (how far shadows reach), so toolbars and grids of cards keep room for them.
  // +0.8 (Unreleased): the parameters (corner roles, spacing and type scales, icon sizes, heading weight and tracking,
  // code size) +0.5 and the motion parameters and their tokens (duration scale, spring, the vocabulary's transitions)
  // +0.3, and the root's tone, which elements read from the document now that their own sheets no longer declare it
  // +0.1. Measured: 6.97 KB before, 7.88 with them.
  // +0.4 (Unreleased): the current-item mark (`currentMark`: its switches at the root and in each data-current-mark
  // scope, what is worked out from them once), the strong border width, the ring room and inset, the named loop speeds
  // and the quiet tone. Measured: 8.25 KB with them.
  // +0.4 (Unreleased): the least line heights and the letter spacing of the languages with tall or joined letters (44 of
  // them, SCRIPTS in tokens/index.ts). It is part of the four sheets below that hold the theme.
  ['packages/elements/css/dist/theme.css', 9.1],
  // + indicator, tab/nav counts, list swipe actions, pull to refresh, server-data loading/error states ≈ 1.1 KB CSS;
  // + remote data (combobox, command, data table, select, tree), indicator, pull to refresh, swipe ≈ 6.7 KB JS.
  // +4.5 KB (2026-12): chart, sparkline, meter, description list, banner, image, chat, form summary, choice cards and page helpers.
  // +3.6 KB (2026-12): scheduler, editor, transfer, cascader, tree select, menubar, submenus, tour, code block, signature.
  // +0.3 KB (0.2.0): status and result. The other new elements (marquee, compare, typewriter, collapsible, fab, phone
  // input, cookie consent, kanban) keep their CSS with the element: see ELEMENT_ONLY in tools/build-css.ts.
  // +0.3 KB (0.2.0): .pm-field-row, phone cards of tables (one-line sort header, column option `stack`), sidebar hidden under the tab bar.
  // +1.1 for the site blocks (site.css): header, hero, features, quotes, call to action, footer and the sign-in layout, used by the public-page templates
  // +0.1: list rows wrap wide trailing content, the hint of a checkbox or switch, vertical tabs as a row on phones, .pm-detail-back, grid options
  // +0.1: .pm-art (stands in for a product photo in the store templates), split and switcher widths read from the container, choice descriptions outside cards
  // +0.1: .pm-pane (a screen-height column with a scrolling body, for chat threads), and the split and switcher widths read from the container
  // +0.1: the same rule (see foundation.css)
  // +0.7 KB (0.2.0): style controls (theme.css above), and every hairline border reads --pm-border-width
  // -2.2 KB (0.2.0): the stylesheets are minified (tools/build-css.ts) and the per-surface component rules went
  // into the surface contract, so the budgets of the bundles were lowered to what they weigh now.
  // +0.2 (0.2.1): neumorphic line-drawn pieces (outline button and badge, tag, key, toggle, step) read --pm-sf-line-raise
  // and --pm-sf-line-press; alerts, accordions, lists, splitters and field parts read the region and control shadows; the
  // data table's selects drop the native box (WebKit drew it without the surface shadow).
  // +0.1 (0.2.1): neumorphic ghost buttons, badges, chat bubbles, calendar days, timeline markers, banners, code
  // blocks and engraved separators (--pm-sf-line-raise, --pm-sf-line-press, --pm-sf-groove-lit).
  // +0.2 (0.2.1): hover and selected states rise and press in on neumorphic (--pm-sf-hover-shadow, --pm-sf-line-press):
  // menu items, options, list and tree rows, table rows, nav items, calendar days and every small hover button.
  // +0.4 (0.2.1): joined button and avatar groups, chart grooves and raised marks, neumorphic tracks, the carousel's
  // Play / Pause bar, the code block drawn by the surface with its Wrap button, engraved table and list rows, and the
  // corner of display settings on public-page templates (.pm-display-corner).
  // +0.5 (0.2.1): consistent heights (xs/xl inputs, checkboxes, phone input), read-only cursors, neumorphic charts,
  // timeline and status, and the tables' scroll fixes: GPU scrolling, row hover paused while scrolling, sticky
  // dividers drawn inside the fill, pinned rows sticky as whole rows, short-overflow fit.
  // +0.4 (0.2.1): the floating tab bar (icon fills, press, current), current-within-a-page nav items, nested nav with
  // a guide line and only the deepest current item filled, the FAB above the tab bar, and modal shadows.
  // +0.2 (0.2.1): hover only where a pointer hovers (@media (hover: hover) around every hover rule, so taps leave
  // nothing lit on a phone) and the list picker's panel, search row and leading column (phone input, data table).
  // +0.3 (0.2.1): outline draws soft pieces by their line (--pm-sf-soft-line on soft buttons, badges, avatars,
  // chat bubbles, counts, icons, current and selected items, kanban lanes) and the top nav's underline.
  // +0.4 (0.2.1, light glass and narrow tables): glass's own muted text, a theme's fixed colour scheme, the narrow data
  // table (rows first: sort and filter behind a toolbar button, labelled filters), the pin separator text and the
  // number-input press.
  // +0.5 (0.2.1, phone audit): touch-size targets on touch screens (field actions, swatches, stars, sort headers, check
  // labels, sliders, splitter), toolbars that scroll in one row with edge fades, and the phone layouts of banner and app bar.
  // +0.1 (0.2.1, editors): the editors' toolbars carved in on neumorphic (groove lines, pressed tools) and the block
  // handle at touch size.
  // +0.1 (0.2.1): picker lists as titled bottom sheets with thumb-sized rows; the button-group seam; the skeleton band.
  // +0.2 (0.5.0): layout width, gutter, section-space and root-size tokens (fluid sizes for large screens).
  // +0.1 (0.6.0): --pm-sf-reach and --pm-sf-raise-reach (how far shadows reach), so toolbars and grids of cards keep room for them.
  // +0.6 (0.6.0, 2026-12-10): boxes for pm-button, pm-theme-switch, pm-segmented and pm-code-block's bar before they are
  // defined, and pm-fab hidden until then, so nothing moves when the elements start.
  // +0.1 (0.6.0, 2026-12-10): form fields (input, select, combobox, colour, date, time, number, phone) hold their label and
  // control height before they are defined, and a select's options stay hidden until then.
  // +1.1 (0.8.0, 2026-12-11): .pm-bulk-bar, the element versions of the scroll area (edge fades and shadows from the
  // scroll position) and the filter bar (search field, Clear all, end group; moved here out of layout.css), and the
  // chart types (combo axis captions, scatter points and bubbles, radar rings, heat-map cells and scale, gauge track
  // and sweep, the line swatch and the marks fading in). Measured: 43.22 KB on 0.7.1, 44.27 with these, and 44.28 with
  // the large view of pm-image holding a pm-zoom (one rule; pm-zoom's own stylesheet ships with the element).
  // +1.0 (0.9.0, 2026-12-11), each measured by leaving its stylesheet out: layout.css as in foundation.css above
  // (0.41), the scheduler's month view (day cells, date and "more" buttons, counts when narrow; 0.27), the app shell's
  // workspace switcher and search button (0.18), the drawer's sizes and its whole-screen phone layout (0.07), and the
  // page button's new name beside the deprecated one, a menu's tick after its text, a list row's own tone and the code
  // block's one column (0.08 together). Measured: 44.28 KB on 0.8.0, 45.31 with them.
  // +0.1 (2026-12-12, the GPT audit's B findings, B17 and the enlarged-text overflow): a field's one column no wider
  // than the field, pin cells and their gap that shrink to fit, rating stars and a button group's buttons and the
  // transfer's buttons that wrap, and calendar days narrower than tall on a narrow screen. Measured: 45.31 KB before,
  // 45.36 with them.
  // +0.1 (Unreleased): a pm-command item's description, a muted line or two under its label. Measured: 45.38 KB
  // before, 45.46 with it.
  // +0.1 (Unreleased): pm-tabs before it is defined, as foundation.css above. Measured: 45.46 KB before, 45.56 with it.
  // +6.7 (Unreleased): the site and docs patterns +3.1 (with the code block's own sheet, the score rings and the page
  // progress bar), the parameters +0.9, the motion vocabulary in every element's sheet +1.1, the transitions (the
  // choices, each overlay's open and closed states, regions, page changes) +1.5, then points of any column count,
  // grids that scroll sideways on a narrow screen, a scope's own text settings and a footer that stays whole +0.1.
  // Then the recipes layer (the focus ring's roles written once, with the list of what joins each) in place of the
  // copies in 49 sheets +0.5. Measured: 45.57 KB before, 52.79 with them.
  // The page shell, page changes, the busy state, the docs article's rhythm, the empty table header and the xs art
  // tile came in at +0.4 (Unreleased); Lightning CSS minifying what ships took 0.4 off. Measured: 52.70 KB.
  // +0.6 (Unreleased): pm-toc's and pm-nav-filter's rules (the contents' indicator and disclosure, the filter's field,
  // count and sticky place in a docs navigation), the combobox's link options before definition and the shared keyframes
  // moved to the foundation. Measured: 53.4 KB.
  // +0.6 (Unreleased): commands as code blocks, choice cards with panels, illustrated card media, the section
  // rhythm, Shiki's CSS-variables theme, list resets on grids and code above a card's link. Measured: 53.50 KB on
  // af7da4b5 (already over the old budget), 53.96 with them.
  // +0.1 (Unreleased): the larger shared section space after a small section, no fieldset frame on a choice grid and
  // card media shown whole (data-fit="contain"). Measured: 53.96 KB before, 54.04 with them.
  // +1.9 (Unreleased): every element on the theme's corner roles, border widths, type scale, spacing and motion tokens (calc() of tokens where literals were), the current-item mark (`currentMark`), focus-ring room in boxes that clip, 44 px touch targets, fields on one box, the quiet tone of ghost buttons and the page-chrome stand-ins. Measured: 55.98 KB with them.
  // +0.1 (Unreleased): current-item bars drawn straight as their own line on lists, trees and the tab bar, the code
  // block's actions kept together, a segment's press reaching over the well's inset and a gap between wrapped rows, an
  // avatar its own size with its status dot. Measured: 56.08 KB with them.
  // +0.1 (Unreleased): pressed buttons (aria-pressed), the theme's pressed current mark (--pm-current-press) on every
  // navigation element, contents that keep their button's room before they start, space after the pager. Measured: 56.2 KB.
  // +0.1 (Unreleased): parts read an app's setting before their own default (var(--pm-chevron, var(--_chevron)), sizes
  // scaling --pm-check-size, --pm-dialog-width and --pm-switch-width) instead of setting it. Measured: 56.3 KB.
  // +0.3 (Unreleased): a row that swipes (pm-scroll-area orientation="horizontal"): its side arrows, the rules that
  // keep its content on one row, `when` turning it off, and the row before the script runs. Measured: 56.6 KB.
  // +0.1 (0.11.1): a corner inside a well is never under the chip corner (max(min(chip, box), box − inset)), in ten
  // rules. Measured: 56.7 KB.
  // +0.4 (Unreleased): the foundation's rules above, three choices side by side or below each other, a breadcrumb on one
  // line, the whole text of a list row that opens nothing, a site header whose actions wrap, wide covers and the footer
  // at the bottom of a short page. Measured: 56.61 KB before, 57.05 with them.
  // +0.3 (Unreleased): a small button on a kanban card and on a list row for what else takes a drag or a swipe, pairs of a
  // label and a value in as many columns as fit, cards of a table that no value makes wider than the table, and a bulk bar
  // that stands above a tab bar and the keyboard. Measured: 64.54 KB before, 64.79 with them.
  // +0.3 (Unreleased): a layer of its own for a text, so that a button or a card in it keeps its look. Its rules are no
  // longer beside those they are like, which costs most of it. Measured: 70.42 KB before, 70.65 with it.
  // +0.1 (0.24.2): space between the parts of a list item, a quote and a definition in a text. Measured: 71.4 KB.
  // +0.1 (0.24.4): what is typed into a mail, web or phone field keeps its order on a page from right to left. Measured: 71.47 KB.
  ['packages/elements/css/dist/prismora.css', 71.5],
  // +0.2 KB (0.2.0): .pm-field-row, phone cards of tables (one-line sort header, column option `stack`), sidebar hidden under the tab bar.
  // +1.1 for the site blocks (site.css): header, hero, features, quotes, call to action, footer and the sign-in layout, used by the public-page templates
  // +0.1: list rows wrap wide trailing content, the hint of a checkbox or switch, vertical tabs as a row on phones, .pm-detail-back, grid options
  // +0.1: .pm-art (stands in for a product photo in the store templates), split and switcher widths read from the container, choice descriptions outside cards
  // +0.1: .pm-pane (a screen-height column with a scrolling body, for chat threads), and the split and switcher widths read from the container
  // +0.1: .pm-toc (the sections of an article, the one being read marked) and prose rhythm inside <section>
  // +0.2 KB (0.2.0): every hairline border reads --pm-border-width (style controls)
  // -2.9 KB (0.2.0): minified, see prismora.css
  // +0.1 (0.2.1): the same surface rules as prismora.css above
  // +0.1 (0.2.1): the same neumorphic pieces as prismora.css above
  // +0.2 (0.2.1): the same hover and selected states as prismora.css above
  // +0.3 (0.2.1): the same joined groups, charts, tracks, carousel bar, code block and engraved rows as prismora.css above
  // +0.4 (0.2.1): the same heights, cursors, charts and table scrolling as prismora.css above
  // +0.4 (0.2.1): the same tab bar, nested nav and modal rules as prismora.css above
  // +0.2 (0.2.1): the same hover media and list picker as prismora.css above
  // +0.3 (0.2.1): the same outline lines as prismora.css above
  // +0.3 (0.2.1, light glass and narrow tables): glass's own muted text, a theme's fixed colour scheme, the narrow data
  // table (rows first: sort and filter behind a toolbar button, labelled filters), the pin separator text and the
  // number-input press.
  // +0.5 (0.2.1, phone audit): touch-size targets on touch screens (field actions, swatches, stars, sort headers, check
  // labels, sliders, splitter), toolbars that scroll in one row with edge fades, and the phone layouts of banner and app bar.
  // +0.1 (0.2.1, editors): the editors' toolbars carved in on neumorphic (groove lines, pressed tools) and the block
  // handle at touch size.
  // +0.1 (0.2.1): the seam between joined buttons of a button group.
  // +0.1 (0.6.0): --pm-sf-reach and --pm-sf-raise-reach (how far shadows reach), so toolbars and grids of cards keep room for them.
  // +0.1 (0.6.0, 2026-12-10): .pm-card-link, a title link that opens the whole card.
  // +0.3 (0.6.0, 2026-12-10): boxes for pm-button, pm-theme-switch, pm-segmented and pm-code-block's bar before they are
  // defined, and pm-fab hidden until then, so nothing moves when the elements start.
  // +0.1 (0.6.0, 2026-12-10): form fields (input, select, combobox, colour, date, time, number, phone) hold their label and
  // control height before they are defined, and a select's options stay hidden until then.
  // +1.1 (0.8.0, 2026-12-11): the same bulk bar, scroll area, filter bar and chart rules as prismora.css above.
  // Measured: 35.92 KB on 0.7.1, 36.98 with them.
  // +1.0 (0.9.0, 2026-12-11): the same layout, scheduler, app shell, drawer, pagination, menu and list rules as
  // prismora.css above. Measured: 36.98 KB on 0.8.0, 38.02 with them.
  // +0.1 (2026-12-12): the same field, pin, rating, transfer and calendar rules as prismora.css above. Measured: 38.02
  // KB before, 38.07 with them.
  // +0.1 (Unreleased): the same command item description as prismora.css above. Measured: 38.09 KB before, 38.16 with it.
  // +6.5 (Unreleased): as prismora.css above, without the theme. Measured: 38.24 KB before, 44.65 now.
  // +0.6 (Unreleased): the same contents, page filter and link option rules as prismora.css above. Measured: 45.3 KB.
  // +0.1 (Unreleased): the code block's bar a step off its background, with its muted labels a step stronger for AA
  // contrast on it. Measured: 45.3 KB before, 45.36 with it.
  // +0.5 (Unreleased): commands as code blocks, choice cards with panels, illustrated card media, the section
  // rhythm, Shiki's CSS-variables theme, list resets on grids and code above a card's link. Measured: 45.43 KB on
  // af7da4b5 (already over the old budget), 45.87 with them.
  // +0.1 (Unreleased): the larger shared section space after a small section, no fieldset frame on a choice grid and
  // card media shown whole (data-fit="contain"). Measured: 45.87 KB before, 45.95 with them.
  // +1.6 (Unreleased): the same as prismora.css above. Measured: 47.58 KB with them.
  // +0.1 (Unreleased): the same as prismora.css above. Measured: 47.68 KB with them.
  // +0.1 (Unreleased): the same as prismora.css above. Measured: 47.8 KB.
  // +0.1 (Unreleased): the same as prismora.css above. Measured: 47.9 KB.
  // +0.3 (Unreleased): the same as prismora.css above. Measured: 48.2 KB.
  // +0.6 (Unreleased): the same as prismora.css above. Measured: 48.3 KB before (over the old budget already), 48.75 with
  // them.
  // +0.3 (Unreleased): the same as prismora.css above. Measured: 55.93 KB before, 56.19 with them.
  // +0.1 (Unreleased): the same as prismora.css above. Measured: 61.41 KB before, 61.5 with it.
  // +0.1 (0.24.2): the same as prismora.css above.
  // +0.1 (0.24.4): the same as prismora.css above. Measured: 62.26 KB.
  ['packages/elements/css/dist/core.css', 62.3],
  // Opt-in utility classes; not part of the bundles above.
  ['packages/elements/css/dist/utilities.css', 3.3],
  // + onMobileChange (nav and dialogs follow a runtime `mobile` switch), nav list role, drawer close ≈ 0.2 KB.
  // +17 KB (2026-12): 17 new elements (chart is the largest). Per-element imports are unchanged: see treeshake.test.ts.
  // +24 KB (2026-12): 13 more elements (editor, scheduler, QR encoder, tree select, cascader, transfer, tour, menubar,
  // virtual list, signature, code block with its highlighter). Still only loaded by pages that take everything.
  // +1.1 KB (2026-12): inline edit, share button, back to top in a scrolling panel, `hidden` on every element.
  // +16 KB (0.2.0): 10 more elements (kanban with drag and keyboard moves, phone input with its calling codes,
  // cookie consent, marquee, compare, typewriter, status, result, collapsible, fab). Per-element imports: treeshake.test.ts.
  // +14 KB (0.2.0): AI answers (<pm-ai-response>): the Markdown reader, the catalogue of components a model may use,
  // the check of what it wrote and the renderer. A page that imports single elements pays for it only when it uses it.
  // -5.5 KB (0.2.0): the standalone file is built for production (Lit without its development checks), and helpers
  // that several elements had their own copy of (byte sizes, CSV fields, reduced motion, platform) are shared.
  // +0.1 KB (0.2.1): the data table's selects carry their own chevron (styles/chevron.ts, generated from select.css).
  // +0.4 KB (0.2.1): the elements' stylesheets carry the neumorphic pieces and hover states (see prismora.css).
  // +2.5 KB (0.2.1): <pm-theme-settings> (display settings: mode, theme, surface, corners, density, text size, motion,
  // transition), the carousel's Play / Pause, keys and focus stop, and the code block's Wrap button.
  // +3.4 KB (0.2.1): the form-control contract (PmFieldElement: validation API, readonly, value/values, form state
  // restore), the overlay contract (show/hide/toggle, pm-request-close, context attributes), translatable labels on
  // every element, and the data table's scroll work (hover pause, short-overflow fit, whole-pixel sticky rows).
  // +0.4 KB (0.2.1): the nav's tab bar and nested items, display settings' own default labels (defaultLabels), and
  // the stylesheets above as the elements carry them.
  // +2.6 KB (0.2.1): Prismora's own list picker in place of native <select> popups (phone input's countries, the data
  // table's filters, page size and cell choices) and the hover media in the elements' stylesheets.
  // +20.7 KB (0.2.1): <pm-block-editor> (blocks, slash menu, formatting bubble, drag handle, its own undo, tables,
  // pictures and videos, paste cleaning, JSON and Markdown output) with its stylesheet and icons. A page that
  // imports single elements pays for it only when it uses it (treeshake.test.ts).
  // +0.4 (0.2.1): the same outline lines in the elements' stylesheets.
  // +0.7 (0.2.1, light glass and narrow tables): glass's own muted text, a theme's fixed colour scheme, the narrow data
  // table (rows first: sort and filter behind a toolbar button, labelled filters), the pin separator text and the
  // number-input press.
  // +0.9 (0.2.1, phone audit): touch-size targets on touch screens (field actions, swatches, stars, sort headers, check
  // labels, sliders, splitter), toolbars that scroll in one row with edge fades, and the phone layouts of banner and app bar.
  // +0.4 (0.2.1, editors): the same, the rich-text editor's icons (shared with the block editor) and the theme
  // switch's `modes` and pointer origin; +0.1 the block editor's menus closing on a press outside and toggling;
  // +0.4 a video's own menu (address), replacing a picture, Cancel on every question, popups kept over the editor.
  // +0.2 (0.2.1): the seam between the buttons of `<pm-button-group>`; `pm-change` with `{ value }` in select, slider, number input.
  // +2.1 (0.2.1): rows that overflow (segmented, tabs: arrows, fades, the choice brought into view); native mobile
  // sheets for pm-select (its list, title, search) and pm-popover; every picker sheet swiped down to close.
  // +0.1 (0.6.0): --pm-sf-reach and --pm-sf-raise-reach (how far shadows reach), so toolbars and grids of cards keep room for them.
  // +0.2 (0.6.0): registerIconLoader, so an icon that is not registered is fetched on demand instead of bundling all.
  // +0.1 (after 0.7.0): `pm-theme-switch` and `pm-theme-settings` take their controller through an accessor of their own
  // and compare what it holds with what they show, so being handed one on a page load draws nothing again (127 bytes
  // gzipped, 218.51 to 218.64 KB: the file was at its budget).
  // +18.7 (0.8.0, 2026-12-11): pm-scroll-area, pm-filter-bar, pm-bulk-bar, pm-wizard, pm-notification-center, the
  // composer's @ mentions and the file upload's crop step, with their stylesheets; and <pm-chart> drawing combo,
  // scatter and bubble, radar, funnel, heat map and gauge charts (one module each in src/chart/), with their tooltips,
  // keys, tables and legends, which the AI catalogue describes. Measured: 218.63 KB on 0.7.1, 237.24 with these.
  // +2.7 (0.8.0, 2026-12-11): pm-zoom (zoom and pan any content: buttons, pinch, wheel, drag, keys), also in pm-image's
  // large view. Measured: 239.97 KB.
  // +1.4 (0.9.0, 2026-12-11), each measured by leaving it out: pm-scheduler's month view (its grid of whole weeks,
  // month steps, per-day lists and counts, with its stylesheet; 0.89), the app shell's stylesheet with the workspace
  // switcher and search button (0.21), a drawer following mobile-variant on phones with its sizes (0.13), a list row's
  // tone, the renamed page button, a menu's tick and the code block's column (0.09), and a chart series' own prefix
  // and suffix (0.05). Measured: 239.97 KB on 0.8.0, 241.36 with them.
  // +0.1 (0.9.0, 2026-12-11): pm-steps and pm-scheduler look away for a frame after they turn narrow or wide, so the
  // new height is not a "ResizeObserver loop" error (87 bytes; the file was at its budget). Measured: 241.45 KB.
  // +0.9 (2026-12-11, the audit's fixes; 959 bytes, measured 241.45 KB before and 242.38 with them): pm-form following
  // a replaced inner form, forgiving a server error on the next edit, handing back only the buttons it held and
  // reading the submitter; every form control telling `disabled` from a fieldset that is off, and settling its form
  // value before pm-input and pm-change; chosen values kept as a list (value-list.ts); pm-wizard and Enter; ids
  // looked up in the element's own tree (id-ref.ts); a moved dialog made modal again; pm-tabs passing a disabled tab
  // when one is closed; pm-zoom's new limits; pm-menu's disabled links; two theme switches following the page.
  // +2.0 (2026-12-12, the GPT audit's B findings; measured 242.42 KB before and 244.37 with them): form controls that
  // publish their reset value and validity before reset() returns and keep an edit when moved (B4, B5); a select and
  // a checkbox group dropping a choice whose option is gone (B6); lists that join to the same text (B7); pm-number-input
  // stepping as a native field in exact decimals (B8, number-step.ts); pm-date-picker checking a value from any source
  // (B9); pm-scheduler placing events by the wall clock (B10); pm-data-table's selection across pages and data, and
  // its pm-export event (B11, B12); pm-form dropping a late answer about another draft (B3); theme controllers that
  // share the saved choice (B13, B14); a dialog shown while closing that stays open; the chart's hidden table in a
  // box, a calendar, button group and app bar that fit a narrow screen; and the styles of the same fixes above.
  // +0.2 (Unreleased; measured 244.40 KB before and 244.62 with them): pm-command's item descriptions (the attribute,
  // `description-key`, the search and the second line with its styles; 0.18) and a chosen link followed as a click on
  // a link (0.04).
  // +0.3 (Unreleased): pm-code-block showing a <pre> highlighted elsewhere as it is (slotted, with its styles for the
  // block, Wrap and max-lines). Measured: 244.64 KB before, 244.90 with it.
  // +10.9 (Unreleased): the site and docs patterns and the code block's variants +3.3, the parameters +1.1, the motion
  // vocabulary +2.2, transitions (src/transition.ts, the lifecycle events of every element that opens and closes, the
  // transition sheet carried by each of them, page changes) +4.3. Measured: 244.90 KB before, 255.76 with them.
  // +3.1 (Unreleased): two elements, pm-toc (the section being read, a disclosure below a width) and pm-nav-filter
  // (narrows a navigation as you type, with its count and keys), and the combobox's link options. Measured: 258.9 KB.
  // +0.4 (Unreleased): controls inside pm-tree items (their clicks and keys), its label slot and data-reveal actions,
  // pm-menu skipping hidden entries, pm-context-menu's long-press click and kept focus, and the code block's bar.
  // Measured: 258.9 KB before, 259.31 with them.
  // +0.8 (Unreleased): commands as code blocks, choice cards with panels, illustrated card media, the section
  // rhythm, Shiki's CSS-variables theme, list resets on grids and code above a card's link. Measured: 259.42 KB on
  // af7da4b5 (already over the old budget), 260.02 with them.
  // +0.3 (Unreleased): tabs and segmented controls draw the chosen item's own mark and the indicator only while the
  // choice slides (the page looks as served in every engine), the indicator sized in fractions of a pixel, and the
  // pressed-in toc toggle and illustrated card media on neumorphic. Measured: 260.02 KB before, 260.37 with them.
  // +2.1 (Unreleased): the same CSS as prismora.css above in the element sheets, theme defaults reflected to
  // data-<prop> (PmElement.themed), the input modality behind the ring of a script's focus and followNavigation().
  // Measured: 262.43 KB with them.
  // +0.1 (Unreleased): the same CSS as prismora.css above in the element sheets, steps and the month calendar choosing
  // their layout before the first paint, and the theme keeping the preferences a page was written with. Measured: 262.58 KB.
  // +0.1 (Unreleased): the same CSS as prismora.css above in the element sheets. Measured: 262.7 KB.
  // +0.2 (Unreleased): the same CSS as prismora.css above, and pm-carousel reading --pm-carousel-per-view from the
  // page when per-view is not set (a resize observer). Measured: 262.9 KB.
  // +0.6 (Unreleased): the same CSS as prismora.css above, and pm-scroll-area's `arrows` and `when` (a media query
  // it follows, and the arrow buttons). Measured: 263.5 KB.
  // +0.1 (0.11.1): the inner-corner floor in the element sheets, as prismora.css above. Measured: 263.6 KB.
  // Live theme defaults add 0.4 KB gzip across all elements. Measured 263.9 KB.
  // 0.16.0. Reduced shared CSS and dependencies including the bundled license notice.
  // +0.3 (Unreleased): dates with the month in words +0.4, phone numbers read as people write them (the trunk prefixes and
  // exit codes) +0.5, one Tab stop in the code field +0.1. Measured: 256.8 KB before, 257.9 with them.
  // +0.7 (Unreleased): what a native field does for its form and its page (as tests/treeshake.test.ts): the text that is
  // kept for Back +0.4, what a script sets counts at once +0.5, how long an `error` counts +0.5. Measured: 256.81 KB
  // before, 258.25 with them.
  // +0.8 (Unreleased): the data table draws its rows by key (lit's `repeat`), so that an edit, the focus and an open list
  // stay with their row. It keeps the selection while rows are away and shows a server's totals. Rows open with the
  // keyboard, and a finger scrolls over a sortable list. Measured: 256.81 KB before, 258.44 with them.
  // +3.4 (Unreleased): the data table (+2.3 by itself, tests/treeshake.test.ts says what for), cards, rows and panes that
  // move with single presses, a virtual list that keeps the row with the focus, and the end of a list told again.
  // Measured: 293.57 KB before, 297.14 with them.
  // +0.9 (Unreleased): the data table (as tests/treeshake.test.ts). Measured: 297.14 KB before, 298.0 with it.
  // +0.1 (Unreleased): an AI answer names everything that was left out of it, also in the parts it draws once. In bytes: 319395
  // (10 over the limit) to 319521.
  // +0.2 (Unreleased): pm-scroll-area tells of its end again when there is more content than before and the end is still
  // in view. In bytes: 319539 to 319725.
  // +0.4 (Unreleased): one look for the labels of all fields that draw together, a table column fitted by its longest cells
  // alone, and a number filter that writes out only the numbers near its own. Measured apart from the rest: 311.91 KB before, 312.28 with them.
  // +1 (Unreleased): both text editors leave out pasted text that its page hides, and read bold and italic, and where
  // they end, from the style of every element. Measured: 311.91 KB before, 312.87 with it.
  // 319.3 to 319.4 (0.22.1): the head of a row in a table looks as the cells beside it do, also in a card.
  // +0.4 (0.24.2): a press during a view transition ends it and reaches what is under it, where it did nothing.
  // +0.1 (0.24.4): the same as prismora.css above, and a menu has the name of its button.
  ['packages/elements/dist/prismora.standalone.js', 321.4],
  // The theme controller without a bundler (dist/theme/browser.js): what a page that saves a visitor's choices loads.
  // -0.3 (Unreleased): it reads the parameters' numbers (theme/params.ts), not their labels and descriptions.
  // Measured: 4.01 KB before, 3.73 after.
  // +0.1 (Unreleased): the preferences a page was written with (<html data-motion>, …) are kept, and come back on a
  // reset. Measured: 3.91 KB.
  // +0.3 (0.24.2): the same as the standalone file above, for a change of colours that is animated.
  ['packages/elements/dist/theme/browser.js', 4.8],
];

describe('size budgets (gzip KB)', () => {
  for (const [file, kb] of BUDGETS) {
    test(`${file} ≤ ${kb} KB`, () => {
      const size = +gz(file).toFixed(1);
      expect(size).toBeLessThanOrEqual(kb);
    });
  }
});
