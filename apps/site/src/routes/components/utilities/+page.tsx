import './UtilitiesPage.css'
import { each } from '#lib/reactive.ts'
import { snippetSheets } from '@prismora/elements/catalog'
import { Code } from '#lib/components/Code.tsx'
import { ComponentNav } from '#lib/components/ComponentNav.tsx'
import '@prismora/elements/css/utilities.css'
import { UTILITY_GROUPS } from '../../../../../../tools/utilities-css'
import { setServerUrl } from '#lib/app-state.ts'

const HELPERS: { file: string; title: string; note: string; names: string[] }[] = [
    { file: 'locale', title: 'Component languages', note: 'Register a message catalog on the document, a subtree or one control. Returns a cleanup function.',
      names: ['provideMessages'] },
    { file: 'ar', title: 'Arabic', note: 'Arabic component messages for provideMessages.',
      names: ['ar'] },
    { file: 'fr', title: 'French', note: 'French component messages for provideMessages.',
      names: ['fr'] },
    { file: 'dom', title: 'Browser', note: 'Keyboard shortcuts (`mod+k`, sequences like `g o`), copying, media queries and breakpoints, visibility, the section a table of contents marks, scroll lock, focus trap, long press and swipe; the parts of markup a script must find (it throws, naming the selector, when one is missing), the element a delegated event came from, and a focus that stays where the person works when a change hides, removes or disables what had it (`keepFocus`: at what you name, or else at the same button of the next row). What listens returns the function that undoes it, for your framework\'s cleanup hook.',
      names: ['hotkey', 'hotkeyLabel', 'copyText', 'watchMedia', 'breakpoint', 'watchBreakpoint', 'prefersReducedMotion', 'inView', 'followHeadings', 'lockScroll', 'focusable', 'trapFocus', 'longPress', 'swipe', 'part', 'refs', 'closestTarget', 'keepFocus'] },
    { file: 'request', title: 'Requests', note: 'A request that a person waits for. The button turns until it has ended and works again however it ends, your message shows when it failed, and a part of the page can show that it loads, then its content or its error. A second press sends nothing, and an answer that comes too late is dropped.',
      names: ['request'] },
    { file: 'storage', title: 'Stored state', note: 'A value that survives a reload, follows other tabs and can be subscribed to: table density, a dismissed tip, the last filter.',
      names: ['persisted'] },
    { file: 'format', title: 'Formatters', note: 'Numbers, money, sizes, durations, dates, relative time and lists in the reader\'s language, on top of `Intl`; and the day a moment has where the reader is, as `2026-12-09` (`localDay`: `toISOString` gives the day in Greenwich).',
      names: ['formatNumber', 'formatCurrency', 'formatPercent', 'formatCompact', 'formatBytes', 'formatDuration', 'formatDate', 'localDay', 'formatRelative', 'formatList', 'initials', 'pluralize'] },
    { file: 'collection', title: 'Lists', note: 'Sort the way people read ("item 2" before "item 10"), group, total, split into pages and search with typos forgiven; and the option a control stands for, with a fallback while it reports nothing.',
      names: ['optionOf', 'sortBy', 'groupBy', 'uniqueBy', 'sumBy', 'chunk', 'fuzzyScore', 'fuzzyFilter'] },
    { file: 'nearest', title: 'Did you mean', note: 'The name that a mistyped one most likely stands for, for a message about an unknown option, command or page.',
      names: ['nearest'] },
    { file: 'download', title: 'Files', note: 'Save rows, or CSV text you made, as CSV (quoted properly, and safe against spreadsheet formulas in user input), JSON or any text.',
      names: ['toCsv', 'downloadCsv', 'downloadJson', 'downloadFile'] },
    { file: 'validate', title: 'Checks', note: 'Check the shape of a single email address, the Luhn digit on a card number, keys on a parsed object and values from a known list.',
      names: ['isCardNumber', 'isEmailAddress', 'isRecord', 'isKey', 'isOneOf'] },
    { file: 'names', title: 'Names', note: 'One spelling rule for each kind of name: attributes and events in kebab-case, properties in camelCase, components in PascalCase, and the React and Svelte event props (`pm-change` → `onPmChange`). The wrappers, the catalogue and the CLI spell names with these.',
      names: ['camelCase', 'kebabCase', 'pascalCase', 'componentName', 'eventProp'] },
    { file: 'timing', title: 'Timing', note: 'Rate limiters for search fields, autosave, scroll and resize handlers.',
      names: ['debounce', 'throttle', 'sleep'] },
    { file: 'code-variants', title: 'Code variants', note: 'The version of a snippet a reader chose (TSX or JSX, npm or bun), shared by every `<pm-code-block sync="…">` of that key and kept for the next visit. Put `codeVariantScript` in the page\'s `<head>` (as an inline script) and server-rendered blocks show the choice before first paint.',
      names: ['codeVariantScript', 'codeVariants', 'readCodeVariant', 'saveCodeVariant', 'codeVariantCss', 'CODE_VARIANTS_KEY', 'CODE_VARIANTS_STYLE'] },
  ];

export default function UtilitiesPage(props: { url: URL }) {
  // Before anything inside renders: the root layout's own call comes after its children are built, too late for the sidebars.
  setServerUrl(props.url)
  /** Class names of a group, without the helper selectors (`.pm-snap-x > *`). */
    const classes = (g: (typeof UTILITY_GROUPS)[number]) => [...new Set([...g.rules.map(([sel]) => sel), g.extra ?? ''].join(' ').match(/\.pm-[a-z0-9-]+/g) ?? [])].map((c) => c.slice(1));
    
    const HELPER_CODE = `import { hotkey, persisted, formatCurrency, fuzzyFilter, downloadCsv, debounce, request } from '@prismora/elements/utils';
  import { toast } from '@prismora/elements/toast';

  // Open search with Cmd+K or Ctrl+K. Call the returned function to remove the shortcut.
  const off = hotkey('mod+k', () => palette.show());

  // Remember a choice across reloads and tabs.
  const density = persisted('orders:density', 'comfortable');
  density.subscribe((value) => table.density = value);

  // Search as the reader types, without a request per key.
  search.addEventListener('pm-input', debounce((e) => {
    table.rows = fuzzyFilter(orders, e.detail.value, ['customer', 'email']);
  }, 200));

  // Send a form: the button turns, the alert says when it failed, and both are ready for the next try.
  const sent = await request(() => save(new FormData(form)), { button, failed });
  if (sent.ok) toast('Saved');

  formatCurrency(1234.5, 'EUR');      // "€1,234.50"
  downloadCsv('orders', table.rows);  // orders.csv`;
    const EFFECTS = `<div class="pm-cols-3 pm-gap-4">
    <div class="pm-glow pm-rounded-lg pm-p-5 pm-bg-surface">pm-glow</div>
    <div class="pm-gradient-border pm-rounded-lg pm-p-5">pm-gradient-border</div>
    <div class="pm-shimmer pm-rounded-lg pm-p-5 pm-bg-accent">pm-shimmer</div>
    <div class="pm-dots pm-border pm-rounded-lg pm-p-5">pm-dots</div>
    <div class="pm-grid-lines pm-border pm-rounded-lg pm-p-5">pm-grid-lines</div>
    <div class="pm-spotlight pm-border pm-rounded-lg pm-p-5 pm-hover-lift">pm-spotlight</div>
  </div>`;

    const box = (t: string) => `<div class="u-box">${t}</div>`;
    const SECTIONS: { id: string; title: string; note: string; code: string; group: 'Layout' | 'Helpers' }[] = [
      { group: 'Layout', id: 'stack', title: 'Stack', note: 'Children in a column with even spacing. Set the space with `--pm-gap`.',
        code: `<div class="pm-stack" style="--pm-gap: var(--pm-space-3)">\n  ${box('One')}\n  ${box('Two')}\n  ${box('Three')}\n</div>` },
      { group: 'Layout', id: 'cluster', title: 'Cluster', note: 'Items in a row that wrap when space runs out: button rows, tags, toolbars. `pm-spacer` pushes what follows to the end.',
        code: `<div class="pm-cluster">\n  ${box('Filter')}\n  ${box('Sort')}\n  <span class="pm-spacer"></span>\n  ${box('Export')}\n</div>` },
      { group: 'Layout', id: 'grid', title: 'Grid', note: 'As many equal columns as fit. `data-min="2xs"` (6rem, rings and small figures), `"xs"` (9rem, swatches and tiles), `"sm"` (12rem) or `"lg"` (20rem) sets the narrowest a column may be (16rem otherwise, or any `--pm-grid-min`); no media queries needed. `data-narrow="scroll"` turns it into one row that scrolls sideways and snaps on a narrow screen (see Features).',
        code: `<div class="pm-grid" data-min="xs">\n  ${box('1')}\n  ${box('2')}\n  ${box('3')}\n  ${box('4')}\n  ${box('5')}\n</div>` },
      { group: 'Layout', id: 'split', title: 'Split', note: 'A sidebar next to main content. The sidebar is `--pm-side` wide; when the main part would get narrower than `--pm-split-min`, the two stack.',
        code: `<div class="pm-split" style="--pm-side: 12rem">\n  ${box('Sidebar')}\n  ${box('Main content')}\n</div>` },
      { group: 'Layout', id: 'switcher', title: 'Switcher', note: 'A row of equal parts that turns into a column all at once when the container is narrow (never two-plus-one).',
        code: `<div class="pm-switcher">\n  ${box('Plan')}\n  ${box('Usage')}\n  ${box('Billing')}\n</div>` },
      { group: 'Layout', id: 'container', title: 'Container and centre', note: '`pm-container` centres page content with side padding (`--pm-width-page` by default; `--pm-container` sets another width). `pm-center` centres one child both ways.',
        code: `<div class="pm-center" style="min-block-size: 8rem">\n  ${box('Centred')}\n</div>` },
      { group: 'Layout', id: 'scroll-x', title: 'Horizontal scroll', note: 'Wide content scrolls inside its box instead of widening the page. Add `tabindex="0"` so keyboard users can scroll it.',
        code: `<div class="pm-scroll-x" tabindex="0" role="region" aria-label="Weekly numbers">\n  <div class="pm-cluster" style="flex-wrap: nowrap; inline-size: max-content">\n    ${['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'].map(box).join('\n    ')}\n  </div>\n</div>` },
      { group: 'Layout', id: 'swipe-row', title: 'Row that swipes', note: 'A row of buttons, chips or tabs stays on one row the reader swipes, instead of wrapping. `arrows` shows a button at a side while more is hidden past it; `when` limits it to a media query (here a phone: on a wider screen the row wraps as usual). The element scrolls with the keyboard on its own.',
        code: `<pm-scroll-area label="Filters" orientation="horizontal" arrows when="(width < 40rem)">\n  <div class="pm-cluster">\n    ${['All', 'Open', 'Closed', 'Assigned to me', 'Mentioned', 'Waiting for review', 'Archived'].map((t) => `<pm-button size="sm" variant="soft" tone="neutral">${t}</pm-button>`).join('\n    ')}\n  </div>\n</pm-scroll-area>` },
      { group: 'Helpers', id: 'aspect', title: 'Aspect ratio', note: 'Keeps a box (image, video, map, embed) at a fixed ratio so nothing jumps when it loads. Set `--pm-ratio`.',
        code: `<div class="pm-aspect u-fill" style="--pm-ratio: 21 / 9; max-inline-size: 24rem"></div>` },
      { group: 'Helpers', id: 'scroll-area', title: 'Scroll area', note: 'A scrolling box with thin themed scrollbars; `data-fade` fades the edges where more content is hidden. `--pm-scroll-height` sets the height.',
        code: `<div class="pm-scroll-area pm-stack" data-fade tabindex="0" role="region" aria-label="Activity" style="--pm-scroll-height: 9rem; --pm-gap: var(--pm-space-2)">\n  ${['Ada signed in', 'Invoice 1042 paid', 'Grace joined the team', 'Plan changed to Pro', 'Export finished', 'Password updated', 'New comment on Roadmap', 'Backup completed'].map(box).join('\n  ')}\n</div>` },
      { group: 'Helpers', id: 'details', title: 'Disclosure', note: 'The native `<details>` element, styled: keyboard and screen-reader support come from the browser. For a group where one opens at a time, use Accordion.',
        code: `<details class="pm-details">\n  <summary>Shipping and returns</summary>\n  <p>Orders ship within two working days. Returns are free for 30 days.</p>\n</details>` },
      { group: 'Helpers', id: 'choice', title: 'Choice cards', note: 'Any radio or checkbox label becomes a selectable card with `data-card`. In components: `variant="card"` on a radio or checkbox group. Three cards stand side by side or below each other, never two and one. On `.pm-choice-grid`, `data-columns="2"` to `"4"` caps the columns so the cards fill even rows, and `data-panels` puts the element after each card under all of them, shown while that card is checked, with no script (a config per host, a form per plan).',
        code: `<div class="pm-choice-grid">\n  <label class="pm-check-label" data-card><input type="radio" class="pm-radio" name="u-plan" checked><span class="pm-check-text"><span>Monthly</span><span class="pm-check-desc">$12 per seat</span></span></label>\n  <label class="pm-check-label" data-card><input type="radio" class="pm-radio" name="u-plan"><span class="pm-check-text"><span>Yearly</span><span class="pm-check-desc">$10 per seat, billed once</span></span></label>\n</div>` },
      { group: 'Helpers', id: 'dl', title: 'Description list', note: 'Label and value pairs on a native `<dl>`. Add `data-divided` for lines and `data-layout="vertical"` to stack.',
        code: `<dl class="pm-dl" data-divided>\n  <div><dt>Order</dt><dd>#1042</dd></div>\n  <div><dt>Status</dt><dd>Shipped</dd></div>\n  <div><dt>Total</dt><dd>$128.00</dd></div>\n</dl>` },
      { group: 'Helpers', id: 'sticky', title: 'Sticky header', note: 'Keeps a header or action bar in view while its section scrolls. `--pm-sticky-offset` leaves room for a fixed app bar, `data-edge="bottom"` pins a footer instead. Wrap the content in `pm-sticky-inner` and import `css/components/sticky-stuck.css` to get a shadow only while it is stuck (browsers with scroll-state queries; it is a sheet of its own because some CSS bundlers cannot parse those queries yet).',
        code: `<div class="pm-scroll-area" tabindex="0" role="region" aria-label="Invoices" style="--pm-scroll-height: 12rem">\n  <header class="pm-sticky"><div class="pm-sticky-inner u-box">Invoices · 24</div></header>\n  ${['INV-1048', 'INV-1047', 'INV-1046', 'INV-1045', 'INV-1044', 'INV-1043', 'INV-1042', 'INV-1041'].map((t) => `<p>${t}</p>`).join('\n  ')}\n</div>` },
      { group: 'Helpers', id: 'sticky-side', title: 'Sticky side column', note: 'A summary, filter list or table of contents that stays in view beside a long column (an order summary next to a checkout form). `--pm-sticky-top` is the distance from the top; it has no background of its own.',
        code: `<div class="pm-split" data-side="end" style="--pm-side: 12rem">\n  <div class="pm-stack">\n    ${box('Step 1')}\n    ${box('Step 2')}\n    ${box('Step 3')}\n  </div>\n  <aside class="pm-sticky-side">${box('Summary')}</aside>\n</div>` },
      { group: 'Helpers', id: 'pane', title: 'Pane', note: 'A column as tall as the screen allows, for chat and other screens where the list scrolls and the input stays put. `pm-pane-body` is the part that scrolls; `--pm-pane-offset` is the height of what is above and below the pane. With `data-fill` a pane is as tall as the box it is in instead (a split view\'s pane, a grid cell, another pane\'s body), so panes nest: here the body holds a second pane, whose own header stays put over its log. With `data-screen` a pane is exactly the screen\'s height, with no floor or cap: a full-screen workspace (an editor, a map) whose regions scroll on their own while the page never does; `data-inset` gives a pane room inside its edges (`--pm-pane-inset`), so its rows do not touch its frame.',
        code: `<div class="pm-pane" style="--pm-pane-offset: calc(100dvh - 14rem)">\n  ${box('Header')}\n  <div class="pm-pane-body pm-scroll-area pm-stack" tabindex="0" role="region" aria-label="Messages">\n    ${['Hello', 'How can I help?', 'An invoice is missing', 'Which month?', 'October', 'Found it'].map(box).join('\n    ')}\n  </div>\n  ${box('Message box')}\n</div>\n<div class="pm-pane" style="--pm-pane-offset: calc(100dvh - 12rem)">\n  ${box('Build')}\n  <div class="pm-pane-body">\n    <div class="pm-pane" data-fill>\n      ${box('Log · 6 lines')}\n      <div class="pm-pane-body pm-scroll-area pm-stack" tabindex="0" role="region" aria-label="Log">\n        ${['Compiling', 'Bundling', 'Measuring', 'Writing', 'Checking', 'Done'].map(box).join('\n        ')}\n      </div>\n    </div>\n  </div>\n</div>` },
      { group: 'Helpers', id: 'toc', title: 'Table of contents', note: 'Links to the sections of a long page; `data-level="3"` sets a subsection further in. `followHeadings(nav)` from `utils/dom` marks the section being read (`aria-current="location"`), by where a link to its heading lands (`scroll-margin-top`), and the last one at the end of the page, also in a scrolling container; `{ onChange }` tells you the id instead, to draw the mark yourself.',
        code: `<nav class="pm-toc" aria-label="On this page">\n  <a href="#stack">Stack</a>\n  <a href="#grid" aria-current="location">Grid</a>\n  <a href="#switcher" data-level="3">Switcher</a>\n  <a href="#split">Split</a>\n</nav>` },
      { group: 'Helpers', id: 'hero-split', title: 'Product hero', note: '`.pm-hero` with `data-layout="split"`: the copy (`.pm-hero-copy`) at the start and the product beside it from 62rem. In the copy, `.pm-announce` links to what is new, `.pm-gradient-text` with `data-motion="sweep"` moves its colours (still with reduced motion), `.pm-shell-command` is a command to copy, with the prompt you name in `data-prompt` drawn before it (not copied), and `.pm-facts` a row of figures. `--pm-hero-columns` sets the two columns (equal by default) and `--pm-gradient-sweep-duration` the sweep; the headline (an `h1`, or `.pm-hero-title` for a hero under the page\'s own `h1`) is `--pm-font-size-hero`, from the type parameters. `data-fill` makes any hero fill the screen under the header (a 404). A `pm-copy-button` holds its box before its script has loaded.',
        code: `<section class="pm-hero" data-layout="split" style="padding-block: 1rem; --pm-font-size-hero: 2.5rem">\n  <div class="pm-hero-copy">\n    <a class="pm-announce" href="#hero-split"><span class="pm-badge" data-variant="solid">2.0</span>Shared workspaces →</a>\n    <h2 class="pm-hero-title">Ship it, <span class="pm-gradient-text" data-motion="sweep">today.</span></h2>\n    <div class="pm-shell-command" data-prompt="$"><code>npm create acme</code><pm-copy-button value="npm create acme"></pm-copy-button></div>\n    <ul class="pm-facts"><li><strong>99.9%</strong> uptime</li><li><strong>12k</strong> teams</li></ul>\n  </div>\n  ${box('Product')}\n</section>` },
      { group: 'Helpers', id: 'site-section', title: 'Section and intro', note: 'A band of a product page, with no CSS of your own. `.pm-site-section` is as wide as the page (`--pm-container`, the page width) inside the gutter, with `--pm-section-space` above and below (`data-space="sm"`: `--pm-section-space-sm`; both follow the space parameters) and `--pm-gap` between what it holds; two sections in a row share one space, the larger of theirs; a link to it stops below a sticky header. `.pm-site-intro` is its centred heading block: an eyebrow, an `h2` at `--pm-font-size-section` and a lead. Put the rows that follow in the same section: a split, features, steps, logos or stats.',
        code: `<section class="pm-site-section" data-space="sm">\n  <div class="pm-site-intro">\n    <p class="pm-eyebrow">Why teams switch</p>\n    <h2>Everything in one place.</h2>\n    <p class="pm-lead">Plans, files and talk, kept together.</p>\n  </div>\n  ${box('A row: features, steps, logos or stats')}\n</section>` },
      { group: 'Helpers', id: 'site-split', title: 'Split section and points', note: '`.pm-site-split` sets a section\'s text beside one visual on twelve columns: the copy (`.pm-site-split-copy`: eyebrow, `h2`, lead, then anything) over five, the visual (`.pm-site-split-visual`) over six, one column apart, so a visual is never wider than half the content, and the two are centred on each other. `data-reverse` puts the visual first; under 56rem it follows its text. The heading is a section heading (`--pm-font-size-section`). `.pm-site-points` lists what the section holds: each point one link (its title, underlined quietly) and one sentence; `data-columns` (2 to 4) or `--pm-points-columns` (any count) sets them in up to that many columns, fewer where a column would be narrower than `--pm-points-min` (10rem), and one on a narrow screen (under 40rem).',
        code: `<div class="pm-site-split">\n  <div class="pm-site-split-copy">\n    <p class="pm-eyebrow">Storage</p>\n    <h2>Files that follow your team.</h2>\n    <p class="pm-lead">Every upload is versioned and shared in one place.</p>\n    <ul class="pm-site-points">\n      <li><a href="#site-split">Versions</a><p>Every change kept for 90 days.</p></li>\n      <li><a href="#site-split">Sharing</a><p>One link, with the rights you choose.</p></li>\n    </ul>\n  </div>\n  <figure class="pm-site-split-visual" style="margin: 0">${box('Visual')}</figure>\n</div>` },
      { group: 'Helpers', id: 'features', title: 'Features, steps, logos and stats', note: 'The rows of a product page, with no CSS of your own. `.pm-features` lays `.pm-feature` items in as many columns as fit (`--pm-features-min`, 16rem). `.pm-site-steps` numbers the steps of a how-to (`<ol>`, each step an `h3` and a sentence; `--pm-steps-min`). `.pm-logos` is a centred, wrapping strip of `.pm-logo`. `.pm-stats` shows a few large figures with a label under each (`<dl>`: `dt` the label, `dd` the figure); for figures inline with text use `.pm-facts`. Every size, gap and colour is a token, so they follow the theme and its parameters. With `data-narrow="scroll"`, `.pm-features`, `.pm-site-steps` and `.pm-grid` become one row on a screen under 40rem that scrolls sideways and snaps, each item `--pm-narrow-item` wide (82%) so the next one peeks in, out to the gutter and with no scrollbar drawn; give the list `tabindex="0"` and an `aria-label` so the keyboard can scroll it and a screen reader says what it holds.',
        code: `<ul class="pm-features">\n  <li class="pm-feature"><span class="pm-feature-icon">${'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z"/></svg>'}</span><h3>Fast</h3><p>Pages draw on the server and load in one request.</p></li>\n  <li class="pm-feature"><span class="pm-feature-icon">${'<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>'}</span><h3>Private</h3><p>Nothing leaves your servers.</p></li>\n</ul>\n<ol class="pm-site-steps">\n  <li><h3>Install</h3><p>One command.</p></li>\n  <li><h3>Pick a colour</h3><p>The theme follows.</p></li>\n  <li><h3>Ship</h3><p>No CSS to write.</p></li>\n</ol>\n<ul class="pm-logos" aria-label="Used by">\n  <li class="pm-logo">Northwind</li><li class="pm-logo">Acme</li><li class="pm-logo">Globex</li>\n</ul>\n<dl class="pm-stats">\n  <div><dt>Teams</dt><dd>12k</dd></div>\n  <div><dt>Uptime</dt><dd>99.9%</dd></div>\n  <div><dt>Countries</dt><dd>48</dd></div>\n</dl>` },
      { group: 'Helpers', id: 'score', title: 'Score and figures', note: '`.pm-score` is a figure out of 100 in a ring (an audit score), filled to `--pm-value` in its `data-tone`; `data-size="sm | lg"`. The plain-HTML `.pm-meter` takes its value as `--pm-value` too, and `data-fill="gradient"` draws it in the theme\'s two colours. With `data-reveal` both fill as they scroll into view (not with reduced motion).',
        code: `<div class="pm-cluster pm-gap-6">\n  <div class="pm-score" data-tone="success" data-reveal style="--pm-value: 100"><span class="pm-score-value">100</span><span class="pm-score-label">Performance</span></div>\n  <div class="pm-score" data-tone="warning" style="--pm-value: 72"><span class="pm-score-value">72</span><span class="pm-score-label">SEO</span></div>\n</div>\n<div class="pm-meter" data-fill="gradient" data-reveal style="inline-size: 20rem; max-inline-size: 100%"><div class="pm-meter-head"><span>Storage</span><span class="pm-meter-value">3.7 GB / 4 GB</span></div><div class="pm-meter-track"><div class="pm-meter-fill" style="--pm-value: 92"></div></div></div>` },
      { group: 'Helpers', id: 'docs', title: 'Docs layout', note: 'The page list, the article and its table of contents. The list is a column from 50rem and the contents from 72rem, both sticking under the header (`--pm-docs-top`, 5rem); narrower, `.pm-docs-open` shows instead (a floating button that opens the list in a drawer). `--pm-docs-measure` is the article\'s width. For the article, `.pm-prose` with `data-divided` starts each h2 under a rule, and `<a class="pm-anchor">` in a heading is a link to it, shown on hover and focus. A site header\'s nav with `data-current="accent"` marks the current page in the accent colour; a `.pm-nav` in a sheet has rows for a thumb.',
        code: `<div class="pm-docs" style="--pm-docs-top: 0; padding: 0; inline-size: 100%">\n  <aside class="pm-docs-nav" aria-label="Documentation">${box('Pages')}</aside>\n  <article class="pm-docs-main pm-prose" data-divided>\n    <h2 id="docs-a"><a class="pm-anchor" href="#docs-a" aria-label="Link to this section">#</a>Routing</h2>\n    <p>Files in src/routes become pages.</p>\n  </article>\n  <aside class="pm-docs-toc" aria-label="On this page"><nav class="pm-toc"><a href="#docs-a" aria-current="location">Routing</a></nav></aside>\n</div>` },
      { group: 'Helpers', id: 'page-progress', title: 'Page progress', note: 'A thin bar across the top of the window while the next page loads. Your router feeds it: `--pm-progress` (0 to 1) is how far it got, `--pm-progress-visible` (0 or 1) whether it shows; without that, it shows while the progress is above 0. Leaving, it stays full and fades. `--pm-page-progress-end` colours its end. The Frameworks page shows how to feed it from several routers.',
        code: `<div class="pm-page-progress" aria-hidden="true" style="position: relative; --pm-progress: 0.6"></div>` },
      { group: 'Helpers', id: 'pager', title: 'Pager', note: 'The previous and the next page of a sequence (docs, a course): two interactive cards with `rel="prev"` and `rel="next"`. Next keeps the end side when it is alone; under 30rem they stack. The arrows are for the eye only, and turn in right-to-left pages.',
        code: `<nav class="pm-pager" aria-label="Pages">\n  <a class="pm-card" data-size="sm" data-interactive rel="prev" href="#toc"><span class="pm-caption">Previous</span><span class="pm-card-title">Routing</span></a>\n  <a class="pm-card" data-size="sm" data-interactive rel="next" href="#toc"><span class="pm-caption">Next</span><span class="pm-card-title">Stores</span></a>\n</nav>` },
      { group: 'Helpers', id: 'skip-link', title: 'Skip link', note: 'The first link of a page, to jump past the header to the content. Out of sight until it has focus (press Tab on a page), then a button in the top corner.',
        code: `<a class="pm-skip-link" href="#main">Skip to content</a>\n<p class="pm-muted">Tab to the link above to see it.</p>` },
      { group: 'Helpers', id: 'loading-shapes', title: 'Loading shapes', note: 'An article or a card while its content loads, with no sizes of your own. `.pm-skeleton` with `data-shape="heading"` (the title size, about half the width), `"eyebrow"` (the label size), `"lead"` (the large size), `"text"` (a line of body text), `"block"` (an image, a chart or code, with a surface\'s corner) or `"circle"`; `data-width="short|half|long"` varies the length of a line.',
        code: `<div class="pm-stack" role="status" aria-busy="true" aria-label="Loading the article">\n  <span class="pm-skeleton" data-shape="eyebrow"></span>\n  <span class="pm-skeleton" data-shape="heading"></span>\n  <span class="pm-skeleton" data-shape="lead" data-width="long"></span>\n  <span class="pm-skeleton" data-shape="block"></span>\n  <span class="pm-skeleton" data-shape="text"></span>\n  <span class="pm-skeleton" data-shape="text" data-width="half"></span>\n</div>` },
      { group: 'Helpers', id: 'art', title: 'Placeholder art', note: 'A tinted box with an icon where a product photo or illustration will go, so a page looks finished before the images exist. The icon grows with the box. `data-tone` picks the colour, `data-size="sm"` makes a thumbnail, `data-size="cover"` the wide and low picture above an article or in a post.',
        code: `<div class="pm-cluster">\n  <div class="pm-art" data-tone="accent" style="inline-size: 9rem">▲</div>\n  <div class="pm-art" data-tone="success" style="inline-size: 9rem">●</div>\n  <div class="pm-art" data-size="sm" data-tone="warning">■</div>\n</div>` },
      { group: 'Helpers', id: 'marquee', title: 'Marquee', note: 'A slowly moving row (logos, quotes). It pauses on hover and focus, and becomes a row you scroll yourself when reduced motion is on. Repeat the items once so the loop is seamless, and hide the copy from screen readers.',
        code: `<div class="pm-marquee" tabindex="0" role="group" aria-label="Customers">\n  <div class="pm-marquee-track">\n    ${['Northwind', 'Contoso', 'Fabrikam', 'Tailspin', 'Adatum'].map(box).join('')}\n    <span aria-hidden="true" style="display: contents">${['Northwind', 'Contoso', 'Fabrikam', 'Tailspin', 'Adatum'].map(box).join('')}</span>\n  </div>\n</div>` },
      { group: 'Helpers', id: 'fab', title: 'Floating action button', note: 'Add `pm-fab` to a button for the main action of a screen. It stays in the bottom corner, above the tab bar in native phone mode. `data-position="start | center"` moves it. (Shown in place here.)',
        code: `<button class="pm-button pm-fab u-static" data-icon aria-label="New message">+</button>` },
      { group: 'Helpers', id: 'hidden', title: 'Visually hidden', note: 'Text for screen readers only: names for icon buttons, extra context in tables, skip links (it shows again when focused).',
        code: `<button class="pm-button" data-icon>★<span class="pm-visually-hidden">Add to favourites</span></button>` },
    ];
    const md = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/`([^`]+)`/g, '<code>$1</code>');
  return (
    <><div class="pm-container site-doc-shell s-utilities-page"><ComponentNav current="utilities" />
<article class="site-prose" data-wide><div class="pm-cluster"><span class="pm-eyebrow">Foundations</span><span class="pm-badge" data-tone="info" data-size="md">CSS classes</span></div>
<h1>Layout and utilities</h1>
<p class="pm-lead">Small CSS classes for the layout work every screen needs: stacks, rows, responsive grids, sidebars, fixed ratios, scroll areas and a few page helpers. They respond to the space they are given, so most screens need no media queries.</p>
<p>All of them are in <code>@prismora/elements/css</code>. If your app loads the foundation alone, as <code>prismora init</code> sets it up, also import the sheet that is named above a sample.</p>
<nav class="pm-cluster jump" aria-label="Utilities">{each(SECTIONS, (s) => (<><a class="pm-badge" data-variant="outline" data-size="md" href={`#${s.id}`}>{s.title}</a></>))}</nav>
{each(SECTIONS, (s, i) => (<>{(i === 0 || SECTIONS[i - 1]!.group !== s.group) ? (<><p class="pm-eyebrow group">{s.group}</p></>) : null}
<h2 id={s.id}>{s.title}</h2>
<p class="pm-muted" innerHTML={md(s.note)} />
{(snippetSheets(s.code).length) ? (<p class="pm-text-sm pm-muted">Styles:{' '}{each(snippetSheets(s.code), (sheet, n) => (<>{n ? ', ' : ''}<code>{sheet}</code></>))}</p>) : null}
<div class="site-demo-box u-demo" innerHTML={s.code} />
<Code code={s.code.replaceAll(' class="u-box"', '').replace(' u-fill', '').replace(' u-static', '')} lang="markup" label={s.title} /></>))}
<p class="pm-eyebrow group">Utility classes</p>
<h2 id="utility-classes">Utility classes (opt-in)</h2>
<p class="pm-muted">One more stylesheet with{' '}{UTILITY_GROUPS.reduce((n, g) => n + classes(g).length, 0)}{' '}small classes for spacing, size, colour, corners, position and effects. It is not part of{' '}<code>@prismora/elements/css</code>: import it when you want it. Every value is a theme token, so the classes follow your theme, dark mode and surface. They sit in the last cascade layer and win over component styles without{' '}<code>!important</code>.</p>
<Code code={`import '@prismora/elements/css';\nimport '@prismora/elements/css/utilities.css';`} lang="js" label="Import" />
<div class="site-demo-box u-demo" innerHTML={EFFECTS} />
<Code code={EFFECTS} lang="markup" label="Effects" />
{each(UTILITY_GROUPS, (g) => (<><h3 id={`u-${g.id}`}>{g.title}</h3>
<p class="pm-muted" innerHTML={md(g.note)} />
<p class="u-classes">{each(classes(g), (c) => (<><code>{c}</code></>))}</p></>))}
<p class="pm-eyebrow group">JavaScript</p>
<h2 id="helpers">Helpers</h2>
<p class="pm-muted">Small functions that every app ends up writing, tested and ready:{' '}{HELPERS.reduce((n, h) => n + h.names.length, 0)}{' '}of them, with no dependencies. Import from{' '}<code>@prismora/elements/utils</code>, or one file at a time (<code>@prismora/elements/utils/format</code>); a bundler keeps only what you call. They do nothing on a server, so they are safe in code that also renders there.</p>
<Code code={HELPER_CODE} lang="js" label="Helpers" />
{each(HELPERS, (h) => (<><h3 id={`h-${h.file}`}>{h.title}{' '}<span class="pm-text-sm"><code>utils/{h.file}</code></span></h3>
<p class="pm-muted" innerHTML={md(h.note)} />
<p class="u-classes">{each(h.names, (n) => (<><code>{n}</code></>))}</p></>))}
<h2 id="more">Related</h2>
<p>Text utilities are on the{' '}<a href="/components/typography">Typography</a>{' '}page. The app shell (<code>pm-app</code>{' '}with a sidebar that becomes a tab bar or drawer on phones) is covered in{' '}<a href="/docs/mobile">Mobile</a>, and tokens for spacing, radius and elevation in{' '}<a href="/docs/tokens">Tokens</a>.</p></article></div></>
  )
}
