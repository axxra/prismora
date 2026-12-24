import { REPO_URL } from '@prismora/elements/version'


export default function BrowserSupportPage() {
  return (
    <><h1>Browser support</h1>
<p class="pm-lead">Prismora is built on what current browsers do themselves, and says exactly which versions that means.</p>
<h2 id="versions">Supported versions</h2>
<table class="pm-table"><thead><tr><th>Browser</th><th>From version</th><th>Released</th></tr></thead>
<tbody><tr><td>Chrome, Edge and other Chromium browsers</td><td>123</td><td>March 2024</td></tr>
<tr><td>Firefox</td><td>128</td><td>July 2024</td></tr>
<tr><td>Safari (macOS, iOS, iPadOS)</td><td>17.5</td><td>May 2024</td></tr></tbody></table>
<p>
The automated suites (behaviour, accessibility, right-to-left, phone layouts, templates and this site) run in
  Chrome on every push, and in Firefox and in WebKit, the engine of Safari, before a release
  (<code>BROWSER=firefox bun test tests/components.test.ts</code>). The WebKit runs are on Linux: they find what
  differs in the engine, but they are not Safari on a Mac or an iPhone, which is checked by hand. If something differs
  in one browser, that is a bug: please{' '}<a href={`${REPO_URL}/issues/new/choose`}>report it</a>.
</p>
<h2 id="required">What those versions are for</h2>
<p>These features are used everywhere and have no fallback. The newest of them sets the versions above.</p>
<table class="pm-table"><thead><tr><th>Feature</th><th>Used for</th><th>Chrome</th><th>Firefox</th><th>Safari</th></tr></thead>
<tbody><tr><td><code>light-dark()</code></td><td>Every colour token, in light and dark</td><td>123</td><td>120</td><td>17.5</td></tr>
<tr><td>Popover API</td><td>Menus, selects, tooltips, toasts</td><td>114</td><td>125</td><td>17</td></tr>
<tr><td><code>@property</code></td><td>Typed tokens, animated values</td><td>85</td><td>128</td><td>16.4</td></tr>
<tr><td><code>:has()</code></td><td>States that depend on content</td><td>105</td><td>121</td><td>15.4</td></tr>
<tr><td>CSS nesting, cascade layers, container queries</td><td>All component CSS</td><td>120</td><td>117</td><td>17.2</td></tr>
<tr><td><code>oklch()</code>{' '}and{' '}<code>color-mix()</code></td><td>Theme colours</td><td>111</td><td>113</td><td>16.2</td></tr>
<tr><td>Form-associated custom elements</td><td>Every form control</td><td>77</td><td>98</td><td>16.4</td></tr>
<tr><td><code>&lt;dialog&gt;</code></td><td>Dialogs and drawers</td><td>37</td><td>98</td><td>15.4</td></tr></tbody></table>
<h2 id="enhancements">Used when the browser has it</h2>
<p>Newer features only improve what already works. Each has a fallback, so a browser without it loses polish, not function.</p>
<table class="pm-table"><thead><tr><th>Feature</th><th>With it</th><th>Without it</th></tr></thead>
<tbody><tr><td><code>@starting-style</code>,{' '}<code>transition-behavior</code></td><td>Overlays animate in and out</td><td>They appear and disappear at once</td></tr>
<tr><td>Anchor positioning</td><td>The marker of the selected tab slides between tabs</td><td>Each tab draws its own underline</td></tr>
<tr><td>Customizable select (<code>appearance: base-select</code>)</td><td>The native select is styled</td><td><code>pm-select</code>{' '}draws its own list</td></tr>
<tr><td>View transitions</td><td>Pages and app screens slide or fade</td><td>They change at once</td></tr>
<tr><td>Scroll-driven animations</td><td>Reveals and progress follow the scroll</td><td>Content is shown without the effect</td></tr>
<tr><td><code>interpolate-size</code>,{' '}<code>::details-content</code></td><td>Accordions animate their height</td><td>They open at once</td></tr>
<tr><td><code>field-sizing</code></td><td>Text areas grow with their text</td><td>They keep their rows and scroll</td></tr>
<tr><td><code>corner-shape</code></td><td>Corners take the shape an app chooses with <a href="/docs/theming#corner-shape"><code>--pm-corner-shape</code></a></td><td>Round corners, the default everywhere</td></tr>
<tr><td><code>sibling-index()</code></td><td>Lists of any length stagger</td><td>The first items stagger</td></tr>
<tr><td>Relative colours (<code>oklch(from …)</code>)</td><td>On glass, a very dark or very bright brand colour shines through as a softer one</td><td>It shines through as it is</td></tr>
<tr><td><code>CloseWatcher</code></td><td>The Android back gesture closes overlays</td><td>Esc and the close button do</td></tr>
<tr><td><code>ariaNotify()</code></td><td>Toasts are announced directly</td><td>A live region announces them</td></tr>
<tr><td><code>EyeDropper</code></td><td>The colour picker can pick from the screen</td><td>The button is not shown</td></tr></tbody></table>
<h2 id="preferences">User and device settings</h2>
<ul><li><strong>Reduced motion</strong>: movement stops; loading indicators slow down instead.</li>
<li><strong>More contrast</strong>: muted text, links, tone text, the lines of cards and fields, marks and focus rings get stronger, in every theme (<a href="/docs/accessibility#colour-contrast">how much</a>).</li>
<li><strong>Forced colours</strong>{' '}(Windows high contrast): tokens map to system colours, and so do dots, ticks and bars, which are nothing but a coloured ground. What is on or chosen is filled with the system's highlight colour, and the current row or link has a bar in it.</li>
<li><strong>Reduced transparency</strong>: glass surfaces become opaque.</li>
<li><strong>Touch</strong>: targets are at least 44 px, and text fields are 16 px on touch screens so iOS does not zoom.</li>
<li><strong>Right-to-left</strong>: every component uses logical properties and arrows turn with the line; all templates are tested with{' '}<code>dir="rtl"</code>.</li>
<li><strong>Without JavaScript</strong>:{' '}<code>@prismora/elements/css</code>{' '}styles plain HTML (buttons, inputs, tables, cards) by class; the elements need their script.</li></ul>
<h2 id="policy">How the versions move</h2>
<p>
A feature becomes required once it is{' '}<a href="https://web.dev/baseline">Baseline Widely available</a>{' '}(in every
  engine for about two and a half years) or when all three engines have had it for over a year. Raising a version in
  the first table is a breaking change: it is announced in the{' '}<a href="/docs/changelog">changelog</a>{' '}and follows the{' '}
<a href="/docs/versioning">versioning policy</a>.
</p>
<h2 id="runtimes">Servers and build tools</h2>
<ul><li><strong>Server rendering</strong>: every package can be imported in Node without a DOM. See{' '}<a href="/docs/ssr">server rendering</a>.</li>
<li><strong>CLI and MCP server</strong>: Node 20 or newer, or Bun.</li>
<li><strong>Bundlers</strong>: anything that reads package{' '}<code>exports</code>{' '}(Vite, webpack 5, Rollup, esbuild, Turbopack, Parcel). No plugin is needed.</li>
<li><strong>TypeScript</strong>: 5.0 or newer, with{' '}<code>moduleResolution</code>{' '}set to{' '}<code>bundler</code>,{' '}<code>node16</code>{' '}or{' '}<code>nodenext</code>.</li></ul></>
  )
}
