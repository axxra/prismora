

export default function AccessibilityPage() {
  return (
    <><h1>Accessibility</h1>
<p class="pm-lead">Accessibility is built into the tokens and the components, not bolted on.</p>
<p>See <a href="/docs/localization#controls">language, direction and keyboard support by component</a> for guidance on translated controls.</p>
<h2 id="colour-contrast">Colour &amp; contrast</h2>
<ul><li>Text pairs meet WCAG 2.x{' '}<strong>4.5:1</strong>{' '}(body text targets 7:1). Component boundaries and focus rings meet{' '}<strong>3:1</strong>. This is enforced by unit tests across 12 seed colours × light/dark × normal/more contrast.</li>
<li>Text on solid fills automatically switches between white and a dark tint. If neither passes, the fill itself is adjusted.</li>
<li><code>contrast: 'more'</code> checks text, including solid labels and hover states, at <strong>7:1</strong> and control edges and marks at <strong>4.5:1</strong>. The checker rounds colours to displayed sRGB channels. Audit your final theme after pinning colours. Forced-colours mode maps tokens to system colours.</li>
<li>Use <code>--pm-tone-mark</code> for a value drawn directly on a track, as in sliders and meters. Chart series use eight independent light and dark pairs, even with a monochrome brand. Override <code>--pm-chart-1</code> through <code>--pm-chart-8</code> to customise them. Lines and their legend keys also use matching dash patterns.</li>
<li>State is never shown by colour alone: errors have an icon and text, and selected tabs have an underline drawn with a border, so it survives forced colours.</li></ul>
<h2 id="native-first">Native first</h2>
<ul><li>Dialogs use native{' '}<code>&lt;dialog&gt;</code>{' '}+{' '}<code>showModal()</code>: inert page, focus containment, Esc and focus return come from the browser.</li>
<li>Menus, popovers and toasts use the Popover API. Tooltips use{' '}<code>popover="hint"</code>, are hoverable and Esc-dismissible (WCAG 1.4.13).</li>
<li>Accordions are{' '}<code>&lt;details&gt;</code>{' '}and tab panels use{' '}<code>hidden="until-found"</code>, so find-in-page still works.</li>
<li>Form controls are form-associated custom elements (<code>ElementInternals</code>): they submit, reset and validate like native inputs. Labels, hints and errors are wired with{' '}<code>aria-describedby</code>.</li></ul>
<h2 id="motion-transparency">Motion &amp; transparency</h2>
<ul><li>Spatial motion only runs under{' '}<code>prefers-reduced-motion: no-preference</code>. Loading indicators slow down instead of stopping, so busy state is still communicated.</li>
<li>Glass surfaces become opaque under{' '}<code>prefers-reduced-transparency</code>{' '}and get stronger under{' '}<code>prefers-contrast: more</code>.</li>
<li>Toasts never steal focus, pause while hovered or focused, and announce via{' '}<code>ariaNotify()</code>{' '}with a live-region fallback.</li></ul>
<h2 id="keyboard">Keyboard</h2>
<table class="pm-table"><thead><tr><th>Component</th><th>Keys</th></tr></thead>
<tbody><tr><td>Tabs</td><td>←/→ move and select, Home/End</td></tr>
<tr><td>Menu</td><td>↑/↓, Home/End, type-ahead, Esc closes and returns focus</td></tr>
<tr><td>Radio group</td><td>Native arrow-key navigation</td></tr>
<tr><td>Dialog / drawer</td><td>Esc closes (configurable with{' '}<code>dismiss</code>)</td></tr></tbody></table>
<h2 id="focus">Focus ring</h2>
<p>Every control shows one ring on{' '}<code>:focus-visible</code>, in the theme's ring colour, width and offset (<code>focus.width</code>,{' '}<code>focus.offset</code>). A box that scrolls keeps room inside its edges for the ring of what is at them (<code>--pm-ring-room</code>), so no ring is cut. What only a script focuses, an element with{' '}<code>tabindex="-1"</code>{' '}that is not a control (a page's title or main after a client-side page change, the target of a skip link), shows the ring after the keyboard and not after a click: the elements note how the page was last used on{' '}<code>&lt;html data-pm-input="keyboard|pointer"&gt;</code>, kept for the tab's next page. Without script the browser's own{' '}<code>:focus-visible</code>{' '}decides.</p></>
  )
}
