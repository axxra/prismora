import { Code } from '#lib/components/Code.tsx'
import { each } from '#lib/reactive.ts'
import { DENSITY_PRESETS, RADIUS_ALIASES, RADIUS_ROLES } from '@prismora/elements/tokens'
import { CURRENT_MARK_NAMES, DEFAULT_CURRENT_MARK, INPUTS, MOTION_SCALE, STYLE_CONTROLS } from '@prismora/elements/theme'

/** What each way of marking where you are draws on a list, a row of tabs and a menu. */
const MARKS: Record<(typeof CURRENT_MARK_NAMES)[number], string> = {
  track: 'a line along the list (the track) and a bar on it at the current item, which moves along the track',
  bar: 'a bar at the start of the current item (under it in a row), no track',
  soft: 'a soft fill of the tone behind the current item',
  pill: 'the current item raised: the raised surface, its edge and a soft tint',
  pressed: 'the soft fill, with the current item pressed in as a key that is on (sunk in on neumorphic; the fill alone on a surface that draws no press)',
};

/** The parameters of the system (the surface's own are on the surfaces page). */
const PARAMETERS = STYLE_CONTROLS.filter((c) => ['radius', 'space', 'typography', 'icon', 'motion'].includes(c.group))
/** How each derived token follows the parameters. */
const FORMULAS: [string, string][] = [
  ['--pm-radius-surface · -control · -chip', `--pm-radius × its ratio (${Object.entries(RADIUS_ROLES).map(([k, v]) => `${k} ${v}`).join(', ')} by default)`],
  ['--pm-radius-xs … -2xl', '--pm-radius × 0.25, 0.5, 1, 1.5, 2, 3'],
  ['--pm-radius-pill', '--pm-radius-chip × 4: a round end for a small label of your own, square where the corners are square'],
  ['A control inside a box (segment, pill tab, toolbar button)', 'the box\'s radius − the gap around it, never below 0'],
  ['--pm-space-*', 'its rem step × --pm-spacing'],
  ['--pm-control-height-xs … -xl', '--pm-control-height × 0.6 … 1.4 × --pm-density, at least the touch size'],
  ['--pm-font-size-<step>', '--pm-type-base × --pm-type-ratio^step rem, a step above the body shrinking on narrow screens'],
  ['--pm-font-size-title · -h2 · -h3 · -h4 · -label', 'steps 4, 3, 1, 0 and −2; -section is step 5, -hero step 8'],
  ['--pm-font-weight-heading', '--pm-heading-weight, for every heading'],
  ['--pm-line-height-tight · -snug · -normal · -relaxed', 'heading leading, + 0.15; body leading, + 0.15; at least what the script of the language needs (see Typography)'],
  ['--pm-tracking-*', 'heading tracking (×2 for tighter); body tracking + 0.025, 0.06, 0.12em; none where letters join or stack'],
  ['--pm-icon-sm · -md · -lg · -tile', '--pm-icon-base × 1, 1.25, 1.5, 2.5'],
  ['--pm-duration-*', 'its base duration × --pm-motion-scale'],
  ['--pm-ease-spring · press, enter and hover tokens', 'from --pm-motion-spring, and none of the movement where motion is reduced (see Motion)'],
]


export default function ThemingPage() {
  return (
    <><h1>Theming &amp; modes</h1>
<p class="pm-lead">A theme is a config object. Prismora compiles it to CSS custom properties that use{' '}<code>light-dark()</code>, so system light/dark works with zero JavaScript.</p>
<p>Try the <a href="/generator">theme generator</a> to preview both modes. It keeps edits in this browser when storage is available. Copy a link or export a theme to keep a separate copy. Anyone with the link can read that theme. Opening a valid link makes its theme your current one.</p>
<h2 id="stylesheets">Choose one base stylesheet</h2>
<p>Choose one base stylesheet for your theme and component set. Import it once in the root layout. The paths below are relative to <code>@prismora/elements/css</code>.</p>
<table class="pm-table"><thead><tr><th>Component styles</th><th>Built-in theme</th><th>Your complete theme</th></tr></thead>
<tbody><tr><td>Selected components</td><td><code>foundation.css</code></td><td><code>foundation-core.css</code></td></tr>
<tr><td>Elements alone</td><td><code>base.css</code> and <code>theme.css</code></td><td><code>base.css</code></td></tr>
<tr><td>Classes alone</td><td><code>base-classes.css</code> and <code>theme.css</code></td><td><code>base-classes.css</code></td></tr>
<tr><td>All component classes</td><td><code>@prismora/elements/css</code></td><td><code>core.css</code></td></tr></tbody></table>
<p><code>base.css</code> is the smallest that elements can stand on: the reset, focus and accessibility rules, motion, surfaces and tones. An element brings the styles of all it draws, the text and the layout of an AI answer too. For classes in your own markup, add <code>layout.css</code> (stacks, clusters, grids, pages) and <code>typography.css</code> (<code>pm-prose</code> and text) where you use them.</p>
<p>Most of <code>base.css</code> is the room that each element takes before its script has run, so that nothing on the page moves then. A page whose markup is classes alone has no use for it: <code>base-classes.css</code> is <code>base.css</code> without that part, about 3 KB instead of 9. <code>base-elements.css</code> is the part by itself. Load it as well on the pages that use elements.</p>
<p>For example, new bundled starters load the theme-free foundation, an optional font pairing and the CSS from <code>prismora theme build</code>. Import each element you use: it brings its own styles. What it adds to the page gives way to the stylesheets you link, so markup with Prismora's classes looks the same before and after an element loads. The foundation has the classes for layout and text. A component's class, such as <code>pm-card</code> or <code>pm-site-header</code>, also needs its sheet, <code>css/components/&lt;name&gt;.css</code>. Code from <code>prismora add</code>, the MCP server and the <a href="/examples">templates</a> imports the sheets of its classes. <code>prismora doctor</code> names a class that no loaded sheet has, and the import to add.</p>
<Code code={`import '@prismora/elements/css/foundation-core.css'
import './prismora.theme.css'
import '@prismora/elements/button'`} />
<p>Both theme-free sheets require the full theme, including surface rules. Keep <code>foundation.css</code> for partial overrides or when using <code>buildThemeCss(config, {`{ includeSurfaces: false }`})</code> to reuse its surfaces. Existing imports continue to work. Check light and dark modes, nested themes and explicit surfaces before switching.</p>
<h2 id="config-reference">Config reference</h2>
<Code code={`defineTheme({
  seed: '#7c5cff',              // brand colour (hex, rgb(), hsl() or oklch())
  secondary: '#22d3ee',         // optional; otherwise derived from harmony
  harmony: 'analogous',         // mono | analogous | complementary | triadic | split
  neutralChroma: 0.012,         // 0 = pure grey neutrals
  contrast: 'normal',           // 'more': 7:1 for everybody (who asks the system for it gets it anyway)
  status: { danger: '#dc2626' },// override status seeds
  pins: { 'accent-9': '#7c5cff' }, // pin any single scale step

  light: { seed: '#6d4aff' },   // per-mode overrides
  dark: { neutralChroma: 0.02 },

  themes: {                     // extra named themes: data-theme="midnight"
    midnight: { seed: '#8b5cf6', scheme: 'dark' },
    ocean: { seed: '#0ea5e9' }, // follows light/dark mode
  },

  surface: 'glass',

  // Parameters: every one a number, every one optional. See "Parameters" below.
  radius: { base: 12, surface: 2, control: 1, chip: 0.5 }, // or just radius: 12
  space: { density: 0.9, scale: 1, control: 2.5 },
  icon: { size: 1, stroke: 2 },
  motion: { speed: 1, spring: 0.5 },

  // Style options: nothing about a surface is fixed. All optional; see /docs/surfaces#controls.
  shadow: { angle: 0, depth: 1, softness: 1, strength: 1, color: '#1e1b4b' }, // angle: where the light comes from
  border: { width: 1 },
  glass: { blur: 18, opacity: 58, saturation: 170, sheen: 1, edge: 1, tint: '#ffffff' },
  gradient: { angle: 150, strength: 1, sheen: 1, from: '#ede9fe', to: '#cffafe' },
  neumorphic: { highlight: 1, curve: 0, light: '#ffffff' },

  typography: { sans: "'Inter Variable', system-ui", scale: 1.2, base: 1, headingWeight: 600,
    bodyLeading: 1.5, headingLeading: 1.15, tracking: 0, headingTracking: -0.015, code: 0.9 },
  components: { button: { variant: 'soft' }, tabs: { variant: 'pills' } },
});`} />
<p>An option with a misspelt name, or a value outside of its range, does not stop the build: <code>prismora theme build</code>, <code>prismora doctor</code> and <code>createTheme</code> (in the console) name it, with the name you most likely meant. <code>themeWarnings(config)</code> from <code>@prismora/elements/theme</code> gives the same list to a tool of your own.</p>
<p>Every style option is also a custom property (<code>--pm-shadow-depth</code>,{' '}<code>--pm-light-angle</code>,{' '}<code>--pm-border-width</code>…) that you can set on any section, and that the people who use your app can change and save. The{' '}<a href="/docs/surfaces#controls">surfaces guide</a>{' '}lists them all with a live playground.</p>
<h2 id="parameters">Parameters</h2>
<p>Corners, space, type, icons and motion are numbers, not a choice from a list. Each is a custom property that is never declared by Prismora: the CSS reads it with its default, so you can set it on{' '}<code>:root</code>, on any section, or from a theme config, and every token derived from it follows at once. A section says so with{' '}<code>data-tune</code>:</p>
<Code code={`<section data-tune style="--pm-radius: 16px; --pm-radius-control-ratio: 10; --pm-density: 1.15">
  …
</section>`} />
<p>That attribute is the switch: the tokens are worked out again there, and everything below reads them. A Prismora element with a parameter in its own <code>style</code> needs no switch, because it sets it by itself: <code>{'<pm-card style="--pm-radius: 0px">'}</code>. A section with <code>data-surface</code> or a theme of its own has it as well. The people using your app can change them too (<code>ThemeController.tune()</code>, and the sliders of{' '}<code>pm-theme-settings</code>).</p>
<table class="pm-table"><thead><tr><th>Option</th><th>Custom property</th><th>Range</th><th>Default</th></tr></thead>
<tbody>{each(PARAMETERS, (c) => (<><tr><td><code>{c.id}</code></td><td><code>{c.token}</code></td><td>{c.min}–{c.max}{c.unit}</td><td>{c.default}{c.unit}</td></tr></>))}</tbody></table>
<h3 id="derived-tokens">Derived tokens</h3>
<p>Nothing is looked up in a table: each token is a calculation over the parameters, so every value in between works.</p>
<table class="pm-table"><thead><tr><th>Token</th><th>Is</th></tr></thead>
<tbody>{each(FORMULAS, ([t, f]) => (<><tr><td><code>{t}</code></td><td>{f}</td></tr></>))}</tbody></table>
<p>Three corner roles cover everything: a <strong>surface</strong> (card, dialog, popover, panel, code block), a <strong>control</strong> (button, input, select, menu item, tab) and a <strong>chip</strong> (tag, badge, count, kbd, inline code, tooltip, a box to tick). What is a circle by nature stays one: a status dot, a radio button, a spinner, an avatar. A box to tick takes at most 30 % of its side, so that it does not look like a radio. A control radius ratio of 4 or more makes controls fully round: there is no separate pill setting.</p>
<p>The numbers can come from your stylesheet too. The attribute then stands in the markup:</p>
<Code code={`/* <section class="marketing" data-tune> */
.marketing { --pm-radius: 16px; --pm-radius-control-ratio: 10; --pm-density: 1.15; }`} />
<h3 id="current-mark">Where you are</h3>
<p>Every element that shows where you are (the table of contents, a side or top nav, tabs, a tab bar, a menu of places, a list or tree selection) draws it one way, the theme's:{' '}<code>currentMark</code>{' '}in the config, or{' '}<code>data-current-mark</code>{' '}on any section. Each draws it in its own geometry (a bar at the side of a column, under a row) and only one mark. The colours are role tokens,{' '}<code>--pm-current-fg</code>,{' '}<code>--pm-current-bg</code>{' '}and{' '}<code>--pm-current-mark</code>{' '}(the tone's), and the bar is{' '}<code>--pm-current-mark-width</code>{' '}thick (the strong border width).</p>
<table class="pm-table"><thead><tr><th>currentMark</th><th>Draws</th></tr></thead>
<tbody>{each([...CURRENT_MARK_NAMES], (m) => (<><tr><td><code>'{m}'</code>{m === DEFAULT_CURRENT_MARK ? ' (default)' : ''}</td><td>{MARKS[m]}</td></tr></>))}</tbody></table>
<h3 id="deprecated-names">Deprecated names</h3>
<p>The older named choices still work and are read as numbers. They are deprecated and will be removed in 1.0: use the numbers instead.</p>
<table class="pm-table"><thead><tr><th>Name</th><th>Is now</th></tr></thead>
<tbody>{each(Object.entries(RADIUS_ALIASES), ([k, v]) => (<><tr><td><code>radius: '{k}'</code>,{' '}<code>data-radius="{k}"</code></td><td><code>radius: {JSON.stringify(v).replaceAll('"', '').replaceAll(':', ': ').replaceAll(',', ', ')}</code></td></tr></>))}
{each(Object.entries(DENSITY_PRESETS), ([k, v]) => (<><tr><td><code>density: '{k}'</code>,{' '}<code>data-density="{k}"</code></td><td><code>space: {'{'} density: {v} {'}'}</code></td></tr></>))}
{each(Object.entries(MOTION_SCALE), ([k, v]) => (<><tr><td><code>motion: '{k}'</code>{' '}in a theme config</td><td><code>motion: {'{'} speed: {v} {'}'}</code>{' '}(<code>data-motion="{k}"</code>{' '}stays: it is the visitor's own setting)</td></tr></>))}</tbody></table>
<h3 id="without-switches">A smaller stylesheet for one look</h3>
<p>The theme's stylesheet has every surface style, font pairing and preset, so that markup can switch to one of them: <code>data-surface</code>, <code>data-radius</code>, <code>data-density</code>, <code>data-motion</code>, <code>data-font</code> and <code>data-current-mark</code>. A site that keeps the look of its config can leave them out, more than a quarter of the compressed file:</p>
<Code code={`npx @prismora/cli theme build --no-switches`} label="Terminal" />
<p><code>prismora.json</code> keeps the choice, and <code>--switches</code> brings them back. Light and dark mode, named themes, the style controls and what people ask their system for (less motion, more contrast, less transparency) work as before. What needs the switches: the attributes above, <code>surface</code>, <code>radius</code>, <code>density</code> and <code>motion</code> on an element or as its default in <code>components</code>, and those choices in <code>pm-theme-settings</code>. <code>prismora doctor</code> names the places. In code it is <code>{'buildThemeCss(config, { switches: false })'}</code>.</p>
<h2 id="selecting-modes-and-themes">Selecting modes and themes</h2>
<p>A named theme takes every option of the page's theme: colours, pins and per-mode colours, corners, spacing, typography, icons, shadows, motion, the mark of the current item and component defaults. What it leaves out comes from the page, except the palette: a named theme with its own seed starts a fresh one. With nested surfaces, the nearest surface governs a named theme unless that theme specifies a surface of its own.</p>
<p>A name can be any text, such as <code>Smith &amp; Sons</code> or <code>Ocean (dark)</code>. Write the same text in <code>data-theme</code>. Only <code>{'<pm-theme-settings themes="ocean, forest">'}</code> asks for names without a comma, because a comma separates them there.</p>
<h3 id="a-stylesheet-for-each-theme">A stylesheet for each theme</h3>
<p>One stylesheet holds every named theme, and every page loads it. With several themes of which a page shows one, write them apart:</p>
<Code code={`npx @prismora/cli theme build --split
# src/prismora.theme.css          the default theme and what all share: for every page
# src/prismora.theme.ocean.css    [data-theme="ocean"]: for the pages that use it`} label="Terminal" />
<p>Link the second one where the theme is in use, before or after the first. Together they look the same as the one stylesheet. Before you switch to a theme while the page is open, load its file, or the page keeps the default theme. <code>prismora.json</code> keeps the choice for the next build, and <code>prismora doctor</code> checks each file. In code, <code>buildThemeFiles(config)</code> gives <code>{'{ css, themes: [{ name, css }] }'}</code>.</p>
<p>Write the mode and the theme your app starts with on <code>{'<html>'}</code>: <code>{'<html data-mode="dark" data-theme="ocean">'}</code>. A visitor's choice goes over them. "System" is such a choice: the page then follows the device. When the visitor lets go of a choice, or resets the settings, your own mode and theme are back.</p>
<p>A named theme with <code>scheme: 'dark'</code> or <code>scheme: 'light'</code> has only this one. While it is on <code>{'<html>'}</code>, the buttons of <code>pm-theme-switch</code> and the mode in <code>pm-theme-settings</code> are off and say why.</p>
<p>Use <code>parseThemeConfig(value)</code> from <code>@prismora/elements/theme</code> to read incoming JSON before storing it. It leaves out what a theme has no use for: unknown keys, <code>null</code> and empty text. It refuses a value that cannot be written as CSS, and names the field and what it takes. Theme links and stylesheet generation follow the same rules.</p>
<p>To show the default three-icon mode switch before its JavaScript loads, render the static HTML from <code>themeSwitchFallback()</code> inside the element on the server. Include <code>css/components/segmented.css</code> with your foundation or use the complete stylesheet. The fallback follows <code>data-mode</code> on the document, so the no-flash script can select a saved preference before first paint. The registered switch supplies the interactive controls.</p>
<Code code={`import { themeSwitchFallback } from '@prismora/elements/theme'
const switchHtml = \`<pm-theme-switch>\${themeSwitchFallback()}</pm-theme-switch>\``} />
<table class="pm-table"><thead><tr><th>Markup</th><th>Effect</th></tr></thead>
<tbody><tr><td>(nothing)</td><td>Follows the OS light/dark preference.</td></tr>
<tr><td><code>data-mode="light|dark"</code></td><td>Forces a scheme for that element and its subtree.</td></tr>
<tr><td><code>data-theme="ocean"</code></td><td>Switches to a named theme for that subtree.</td></tr></tbody></table>
<p>Both nest, and the nearest one wins: a{' '}<code>data-mode="dark"</code>{' '}card inside a light page renders dark, including all its components.</p>
<div class="site-demo-box pm-cluster"><div class="pm-card" data-size="sm"><b>Page theme</b><button class="pm-button" data-size="sm">Action</button></div>
<div class="pm-card" data-size="sm" data-mode="dark"><b>Forced dark</b><button class="pm-button" data-size="sm">Action</button></div>
<div class="pm-card" data-size="sm" data-theme="sunset"><b>Sunset theme</b><button class="pm-button" data-size="sm">Action</button></div>
<div class="pm-card" data-size="sm" data-theme="forest" data-mode="dark"><b>Forest · dark</b><button class="pm-button" data-size="sm">Action</button></div></div>
<p id="paper">Paper is white. A page is printed in its light colours, whatever mode or theme the screen shows. Browsers leave out backgrounds, but a label on a solid colour (a button, a badge, a chosen day) is printed with its ground. To print a dark page as it is, write <code>{'@media print { :root { color-scheme: dark; } }'}</code> in your own CSS.</p>
<p>The element takes the text, accent, scroll bar and selection colours of its mode or theme. It does not paint a background: use a card, add <code>class="pm-surface-page"</code>, or set your own.</p>
<Code code={`<footer data-mode="dark" class="pm-surface-page">
  <h2>Stay in touch</h2>
  <pm-input label="E-mail address" type="email"></pm-input>
</footer>`} />
<h2 id="runtime-theming">Runtime theming</h2>
<p>Generate and apply a theme in the browser, for example when users pick their own brand colour:</p>
<Code code={`import { createTheme, ThemeController } from '@prismora/elements/theme';

createTheme({ seed: userColor, surface: 'gradient' }); // injects a constructable stylesheet

const theme = new ThemeController();          // persists, syncs tabs, animates
button.onclick = (e) => theme.toggle({ x: e.clientX, y: e.clientY }); // circular reveal`} />
<p>Give{' '}<code>createTheme</code>{' '}a shadow root and it themes that root alone, its host and everything in it: two
  widgets on one page can carry two brands. The document of a frame or of a second window works too. An option that the
  theme does not know is named in the console, with the one you probably meant.</p>
<Code code={`createTheme({ seed: brand }, widget.shadowRoot); // :host rules, nothing outside the widget`} />
<p>A{' '}<code>ThemeController</code>{' '}can be made for one element. The choices are still the visitor's: they are saved, and
  every controller of the page shows them. For a draft, such as a preview in a theme editor, pass{' '}
<code>{'{ save: false }'}</code>. It starts with the saved choices and keeps every change to its element.</p>
<Code code={`const preview = new ThemeController(previewElement, { save: false });
const draft = preview.state;          // a copy: change it freely, then preview.set(draft)
// when a controller that saves loses its element
widgetTheme.dispose();                // stops following other tabs, drops its subscribers`} />
<p><code>reset()</code>{' '}forgets every saved choice and gives the page back as it was written, with its own{' '}
<code>data-mode</code>,{' '}<code>data-theme</code>{' '}and{' '}<code>mobile</code>{' '}attributes and inline style controls.{' '}
<code>{'set({ mode: null })'}</code>{' '}and{' '}<code>{'set({ theme: null })'}</code>{' '}let go of one choice.</p>
<table class="pm-table"><thead><tr><th>Property</th><th>Tells</th></tr></thead>
<tbody><tr><td><code>state.mode</code></td><td>The visitor's choice:{' '}<code>light</code>,{' '}<code>dark</code>{' '}or{' '}<code>system</code>. Without one, the mode you wrote on the root, else{' '}<code>system</code>.</td></tr>
<tr><td><code>resolvedMode</code></td><td>What is drawn now,{' '}<code>light</code>{' '}or{' '}<code>dark</code>, whoever decided it: the visitor, the page, the device or a theme that has only one. Read it for a map, a chart or an embedded frame.</td></tr>
<tr><td><code>fixedMode</code></td><td>The one scheme of the theme in use, or{' '}<code>null</code>. Hide or disable a mode button of your own while it has a value.</td></tr></tbody></table>
<h3 id="theme-transitions">Theme transitions</h3>
<p>A change of mode or theme plays out as a View Transition. The visitor's choice is saved with their other
  preferences (Display settings on this site offers it):{' '}<code>fade</code>{' '}cross-fades,{' '}<code>circle</code>{' '}grows from
  where they clicked (or the focused control),{' '}<code>wipe</code>{' '}sweeps across in the reading direction,{' '}
<code>prism</code>{' '}crosses diagonally while the new colours refract into place,{' '}<code>blur</code>{' '}focuses from the
  old view into the new, and{' '}<code>none</code>{' '}changes at once. Without a choice it is{' '}<code>circle</code>{' '}after a
  click and{' '}<code>fade</code>{' '}otherwise. Nothing moves under reduced motion, or with{' '}<code>data-motion</code>{' '}at{' '}
<code>reduced</code>{' '}or{' '}<code>none</code>; browsers without View Transitions change at once.</p>
<p>Style controls apply immediately. Moving a slider updates its CSS token without restarting a colour transition or rewriting unchanged theme attributes. If browser storage is blocked, changes still apply to the current page.</p>
<Code code={`import { THEME_TRANSITIONS, ThemeController } from '@prismora/elements/theme';

const theme = new ThemeController();
theme.set({ transition: 'prism' }); // one of THEME_TRANSITIONS, or null for the default`} />
<h2 id="element-settings">Settings of elements and layouts</h2>
<p>Each part reads its own settings, which you set in CSS or a <code>style</code> on the page, a section or the element; the nearest one wins, and no part sets one itself. Each is typed: <code>pmStyle()</code> and the <code>PmStyle</code> type take only the kind of value a setting holds, so <code>'40rme'</code> or a length for a duration does not compile. Settings marked published are written by an element for others to read.</p>
<Code code={`import { pmStyle } from '@prismora/elements/theme';

// on an element: writes the settings, and data-tune where one of them is a parameter
pmStyle({ '--pm-radius': '16px', '--pm-listbox-max': 'min(60vh, 24rem)' }, section);

// in a template: the text of a style attribute
<pm-dialog style={pmStyle({ '--pm-dialog-width': '40rem' })}>`} />
<p>Give it <code>undefined</code> for a setting to take it off the element again. In a template, a section with a <a href="#parameters">parameter</a> needs <code>data-tune</code> beside its <code>style</code>.</p>
<p>Import <code>@prismora/elements/css/properties.css</code> as well to have the browser type them too: a value of the wrong kind then gives the default instead of breaking the part, and the setting can be animated. It registers only the settings whose default does not depend on the page's font size or on the context, and it is not in <code>prismora.css</code>: a registered setting always has a value, which is your choice to make.</p>
<table class="pm-table"><thead><tr><th>Custom property</th><th>Value</th><th>Default</th><th>For</th><th>What it sets</th></tr></thead>
<tbody>{each(INPUTS, (i) => (<><tr><td><code>{i.token}</code></td><td><code>{i.syntax === '*' ? 'any' : i.syntax}</code></td><td><code>{typeof i.default === 'string' ? i.default : i.default.join(' | ')}</code></td><td><code>{i.for}</code></td><td>{i.kind === 'published' ? `Published: ${i.about}` : i.about}</td></tr></>))}</tbody></table>
<h3 id="corner-shape">The shape of the corners</h3>
<p>Every corner is round, on every element and in every browser. <code>--pm-corner-shape</code> gives all of them another shape at once: any <code>corner-shape</code> value, such as <code>squircle</code> or <code>bevel</code>. Set it on the page or a section. Circles (an avatar, a radio, a spinner) stay circles, and a browser without <code>corner-shape</code> keeps round corners. How far a corner reaches is the <code>radius</code> of the theme.</p>
<Code code={`:root { --pm-corner-shape: squircle; }`} />
<h2 id="component-defaults">Component defaults</h2>
<p>Set default props for every instance of a component, globally or per subtree:</p>
<Code code={`/* CSS: any subtree can change the default */
.marketing { --pm-default-button-variant: soft; }`} />
<p>Mounted components follow changes to <code>class</code>, <code>style</code>, <code>data-theme</code> and <code>data-mode</code> on their scope, including an enclosing shadow host. An explicit property or attribute takes precedence. Removing the override restores the current default.</p></>
  )
}
