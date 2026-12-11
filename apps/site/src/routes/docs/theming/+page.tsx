import { Code } from '#lib/components/Code.tsx'

export default function ThemingPage() {
  return (
    <><h1>Theming &amp; modes</h1>
<p class="pm-lead">A theme is a config object. Prismora compiles it to CSS custom properties that use{' '}<code>light-dark()</code>, so system light/dark works with zero JavaScript.</p>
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

  surface: 'glass', radius: 'rounded', density: 'comfortable', motion: 'full',

  // Style options: nothing about a surface is fixed. All optional; see /docs/surfaces#controls.
  shadow: { angle: 0, depth: 1, softness: 1, strength: 1, color: '#1e1b4b' }, // angle: where the light comes from
  border: { width: 1 },
  glass: { blur: 18, opacity: 58, saturation: 170, sheen: 1, edge: 1, tint: '#ffffff' },
  gradient: { angle: 150, strength: 1, sheen: 1, from: '#ede9fe', to: '#cffafe' },
  neumorphic: { highlight: 1, curve: 0, light: '#ffffff' },

  typography: { sans: "'Inter Variable', system-ui", scale: 1.2 },
  components: { button: { variant: 'soft' }, tabs: { variant: 'pills' } },
});`} />
<p>Every style option is also a custom property (<code>--pm-shadow-depth</code>,{' '}<code>--pm-light-angle</code>,{' '}<code>--pm-border-width</code>…) that you can set on any section, and that the people who use your app can change and save. The{' '}<a href="/docs/surfaces#controls">surfaces guide</a>{' '}lists them all with a live playground.</p>
<h2 id="selecting-modes-and-themes">Selecting modes and themes</h2>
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
<Code code={`import { THEME_TRANSITIONS, ThemeController } from '@prismora/elements/theme';

const theme = new ThemeController();
theme.set({ transition: 'prism' }); // one of THEME_TRANSITIONS, or null for the default`} />
<h2 id="component-defaults">Component defaults</h2>
<p>Set default props for every instance of a component, globally or per subtree:</p>
<Code code={`/* CSS: any subtree can change the default */
.marketing { --pm-default-button-variant: soft; }`} /></>
  )
}
