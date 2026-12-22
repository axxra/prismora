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
  ['A control inside a box (segment, pill tab, toolbar button)', 'the box\'s radius − the gap around it, never below 0'],
  ['--pm-space-*', 'its rem step × --pm-spacing'],
  ['--pm-control-height-xs … -xl', '--pm-control-height × 0.6 … 1.4 × --pm-density, at least the touch size'],
  ['--pm-font-size-<step>', '--pm-type-base × --pm-type-ratio^step rem, a step above the body shrinking on narrow screens'],
  ['--pm-font-size-title · -h2 · -h3 · -h4 · -label', 'steps 4, 3, 1, 0 and −2; -section is step 5, -hero step 8'],
  ['--pm-font-weight-heading', '--pm-heading-weight, for every heading'],
  ['--pm-leading-tight · -snug · -normal · -relaxed', 'heading leading, + 0.15; body leading, + 0.15'],
  ['--pm-tracking-*', 'heading tracking (×2 for tighter); body tracking + 0.025, 0.06, 0.12em'],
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
<tr><td>All component classes</td><td><code>@prismora/elements/css</code></td><td><code>core.css</code></td></tr></tbody></table>
<p>For example, new bundled starters load the theme-free foundation, an optional font pairing and the CSS from <code>prismora theme build</code>. Import each element you use. To style plain HTML controls, add their <code>css/components/&lt;name&gt;.css</code> sheets.</p>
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
  contrast: 'normal',           // 'more' raises text/border targets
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
<p>Every style option is also a custom property (<code>--pm-shadow-depth</code>,{' '}<code>--pm-light-angle</code>,{' '}<code>--pm-border-width</code>…) that you can set on any section, and that the people who use your app can change and save. The{' '}<a href="/docs/surfaces#controls">surfaces guide</a>{' '}lists them all with a live playground.</p>
<h2 id="parameters">Parameters</h2>
<p>Corners, space, type, icons and motion are numbers, not a choice from a list. Each is a custom property that is never declared by Prismora: the CSS reads it with its default, so you can set it on{' '}<code>:root</code>, on any section, or from a theme config, and every token derived from it follows at once. The people using your app can change them too (<code>ThemeController.tune()</code>, and the sliders of{' '}<code>pm-theme-settings</code>).</p>
<table class="pm-table"><thead><tr><th>Option</th><th>Custom property</th><th>Range</th><th>Default</th></tr></thead>
<tbody>{each(PARAMETERS, (c) => (<><tr><td><code>{c.id}</code></td><td><code>{c.token}</code></td><td>{c.min}–{c.max}{c.unit}</td><td>{c.default}{c.unit}</td></tr></>))}</tbody></table>
<h3 id="derived-tokens">Derived tokens</h3>
<p>Nothing is looked up in a table: each token is a calculation over the parameters, so every value in between works.</p>
<table class="pm-table"><thead><tr><th>Token</th><th>Is</th></tr></thead>
<tbody>{each(FORMULAS, ([t, f]) => (<><tr><td><code>{t}</code></td><td>{f}</td></tr></>))}</tbody></table>
<p>Three corner roles cover everything: a <strong>surface</strong> (card, dialog, popover, panel, code block), a <strong>control</strong> (button, input, select, menu item, tab) and a <strong>chip</strong> (tag, kbd, inline code, tooltip). Badges, dots and counts stay round. A control radius ratio of 4 or more makes controls fully round: there is no separate pill setting.</p>
<Code code={`/* Any section can be tuned on its own */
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
<h2 id="selecting-modes-and-themes">Selecting modes and themes</h2>
<p>A named theme with its own seed starts a fresh palette. It inherits the root style settings and can supply its own secondary colour, pins and per-mode colours. With nested surfaces, the nearest surface governs a named theme unless that theme specifies a surface of its own.</p>
<p>A controller remembers the mode and theme written on its root. Reset restores those values after a visitor preference has overridden them. Use <code>parseThemeConfig(value)</code> from <code>@prismora/elements/theme</code> to check incoming JSON before storing it. Theme links and stylesheet generation use the same validation.</p>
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
<h2 id="runtime-theming">Runtime theming</h2>
<p>Generate and apply a theme in the browser, for example when users pick their own brand colour:</p>
<Code code={`import { createTheme, ThemeController } from '@prismora/elements/theme';

createTheme({ seed: userColor, surface: 'gradient' }); // injects a constructable stylesheet

const theme = new ThemeController();          // persists, syncs tabs, animates
button.onclick = (e) => theme.toggle({ x: e.clientX, y: e.clientY }); // circular reveal`} />
<p>Give{' '}<code>createTheme</code>{' '}a shadow root and it themes that root alone, its host and everything in it: two
  widgets on one page can carry two brands. A{' '}<code>ThemeController</code>{' '}can be made for one element too (a preview
  in a theme editor). It follows the choices saved in other tabs for as long as the window lives, so tell it when
  its element goes away:</p>
<Code code={`createTheme({ seed: brand }, widget.shadowRoot); // :host rules, nothing outside the widget

const preview = new ThemeController(previewElement);
const draft = preview.state;          // a copy: change it freely, then preview.set(draft)
// when the preview closes
preview.dispose();                    // stops following other tabs, drops its subscribers`} />
<p><code>reset()</code>{' '}forgets every saved choice and gives the page back as it was written, with its own{' '}
<code>mobile</code>{' '}attribute and inline style controls.</p>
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

dialog.setAttribute('style', pmStyle({ '--pm-dialog-width': '40rem', '--pm-listbox-max': 'min(60vh, 24rem)' }));`} />
<p>Import <code>@prismora/elements/css/properties.css</code> as well to have the browser type them too: a value of the wrong kind then gives the default instead of breaking the part, and the setting can be animated. It registers only the settings whose default does not depend on the page's font size or on the context, and it is not in <code>prismora.css</code>: a registered setting always has a value, which is your choice to make.</p>
<table class="pm-table"><thead><tr><th>Custom property</th><th>Value</th><th>Default</th><th>For</th><th>What it sets</th></tr></thead>
<tbody>{each(INPUTS, (i) => (<><tr><td><code>{i.token}</code></td><td><code>{i.syntax === '*' ? 'any' : i.syntax}</code></td><td><code>{typeof i.default === 'string' ? i.default : i.default.join(' | ')}</code></td><td><code>{i.for}</code></td><td>{i.kind === 'published' ? `Published: ${i.about}` : i.about}</td></tr></>))}</tbody></table>
<h2 id="component-defaults">Component defaults</h2>
<p>Set default props for every instance of a component, globally or per subtree:</p>
<Code code={`/* CSS: any subtree can change the default */
.marketing { --pm-default-button-variant: soft; }`} />
<p>Mounted components follow changes to <code>class</code>, <code>style</code>, <code>data-theme</code> and <code>data-mode</code> on their scope, including an enclosing shadow host. An explicit property or attribute takes precedence. Removing the override restores the current default.</p></>
  )
}
