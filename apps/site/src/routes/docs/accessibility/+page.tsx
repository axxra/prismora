

export default function AccessibilityPage() {
  return (
    <><h1>Accessibility</h1>
<p class="pm-lead">Accessibility is built into the tokens and the components, not bolted on.</p>
<p>See <a href="/docs/localization#controls">language, direction and keyboard support by component</a> for guidance on translated controls.</p>
<h2 id="colour-contrast">Colour &amp; contrast</h2>
<ul><li>Text meets WCAG 2.x{' '}<strong>4.5:1</strong>{' '}(body text targets 7:1) on the page, a card, a panel, a track, a row under the pointer and a pressed row. Edges of controls, marks and the focus ring meet{' '}<strong>3:1</strong>{' '}there. Unit tests hold this for 72 brand colours, light and dark, with normal and with more contrast.</li>
<li>Every pair of colours that a stylesheet draws is a pair that is checked: a test reads the pairs from the stylesheets and compares them with the lists the checker uses (<code>TEXT_PAIRS</code> and <code>UI_PAIRS</code> in <code>@prismora/elements/color</code>).</li>
<li>What lies over glass, a gradient or light and shade is measured from painted pixels in a real browser: the demo of every component, on each surface, in light and dark. Muted text, lines and the ring are a step stronger there, and the light behind glass is never so dark or so bright that text over it is hard to read, whatever the brand's colour is.</li>
<li>Text on solid fills automatically switches between white and a dark tint. If neither passes, the fill itself is adjusted.</li>
<li>What you put on a ground with a colour takes the colour of its text: links (they keep their underline), and in a solid alert or banner, a message of one's own, a tooltip or <code>pm-bg-accent-solid</code> also muted text, buttons without a fill and the focus ring. A card, a code block, a menu or a dialog in there has the page's colours again.</li>
<li>A visitor who asks the system for more contrast (<code>prefers-contrast: more</code>) gets it with every theme, without a setting of the app: muted text, links and tone text reach{' '}<strong>7:1</strong>, the edges of controls, marks and the focus ring{' '}<strong>4.5:1</strong>, cards and tables have the strong line, and glass is nearly opaque. Solid fills keep their colour, with their label at 4.5:1 or more.</li>
<li><code>contrast: 'more'</code> in the theme is the same for everybody, and for solid fills too. It checks text, including solid labels and hover states, at <strong>7:1</strong> and control edges and marks at <strong>4.5:1</strong>. The checker rounds colours to displayed sRGB channels. Audit your final theme after pinning colours. Forced-colours mode maps tokens to system colours. There a ticked box, the chosen radio and the current slide are filled with the system's highlight colour, and a selected table row has a frame in it.</li>
<li>Use <code>--pm-tone-mark</code> for what is seen by its line or shape: a value on a track (slider, meter), the edge of a ticked box, the bar beside the current item. It is the solid colour where that reaches 3:1, else a step darker or lighter. The line around a control of your own is <code>--pm-sf-control-border</code>: the theme's strong border, a step stronger on glass and neumorphic. Chart series use eight independent light and dark pairs, even with a monochrome brand. Override <code>--pm-chart-1</code> through <code>--pm-chart-8</code> to customise them. Lines and their legend keys also use matching dash patterns.</li>
<li>State is never shown by colour alone: errors have an icon and text, and selected tabs have an underline drawn with a border, so it survives forced colours.</li></ul>
<h2 id="native-first">Native first</h2>
<ul><li>Dialogs use native{' '}<code>&lt;dialog&gt;</code>{' '}+{' '}<code>showModal()</code>: inert page, focus containment, Esc and focus return come from the browser.</li>
<li>What opens gives the focus to the element in it with{' '}<code>autofocus</code>, as a native{' '}<code>&lt;dialog&gt;</code>{' '}does:{' '}<code>{'<pm-input label="Name" autofocus>'}</code>{' '}in a dialog, drawer, popover or detail pane, or an item of a menu. Without one a dialog starts at its close button. Give it to the first field of a form; in a dialog that deletes something, to the button that does not.</li>
<li>Menus, popovers and toasts use the Popover API. Tooltips use{' '}<code>popover="hint"</code>, are hoverable and Esc-dismissible (WCAG 1.4.13).</li>
<li>Accordions are{' '}<code>&lt;details&gt;</code>{' '}and tab panels use{' '}<code>hidden="until-found"</code>, so find-in-page still works.</li>
<li>Form controls are form-associated custom elements (<code>ElementInternals</code>): they submit, reset and validate like native inputs. Labels, hints and errors are wired with{' '}<code>aria-describedby</code>.</li></ul>
<h2 id="motion-transparency">Motion &amp; transparency</h2>
<ul><li>Spatial motion only runs under{' '}<code>prefers-reduced-motion: no-preference</code>. Loading indicators slow down instead of stopping, so busy state is still communicated.</li>
<li>Glass surfaces become opaque under{' '}<code>prefers-reduced-transparency</code>.</li>
<li>Toasts never steal focus, pause while hovered or focused, and announce via{' '}<code>ariaNotify()</code>{' '}with a live-region fallback.</li></ul>
<h2 id="keyboard">Keyboard</h2>
<table class="pm-table"><thead><tr><th>Component</th><th>Keys</th></tr></thead>
<tbody><tr><td>Tabs</td><td>←/→ move and select, Home/End</td></tr>
<tr><td>Menu</td><td>↑/↓, Home/End, type-ahead, Esc closes and returns focus</td></tr>
<tr><td>Radio group</td><td>Native arrow-key navigation</td></tr>
<tr><td>Tree</td><td>Tab reaches the active item, inside a folder too. ↑/↓ move, →/← open and close, Home/End, type-ahead</td></tr>
<tr><td>Table</td><td>With{' '}<code>row-clickable</code>, Tab reaches each row and Enter or Space opens it</td></tr>
<tr><td>Data table</td><td>Arrows, Home/End and Page Up/Down move between cells, Space selects. Enter edits a cell, goes to its control or opens the row (<code>row-clickable</code>). Esc comes back</td></tr>
<tr><td>Sortable list, kanban</td><td>Space picks up, arrows move, Space drops, Esc puts it back</td></tr>
<tr><td>Dialog / drawer</td><td>Esc closes (configurable with{' '}<code>dismiss</code>)</td></tr>
<tr><td>App shell</td><td>Tab stays in the open navigation drawer, and in a detail pane that fills a phone. Esc closes them and goes back to the button</td></tr></tbody></table>
<p>One press of Enter or Space does one thing. When your handler opens a dialog, closes one or moves the focus as the key goes down, the rest of that press does not reach what has the focus now: it presses no button and types nothing there. This holds on every page with an element of Prismora, for your own handlers too.</p>
<h2 id="focus">Focus ring</h2>
<p>Every control shows one ring on{' '}<code>:focus-visible</code>, in the theme's ring colour, width and offset (<code>focus.width</code>,{' '}<code>focus.offset</code>). On a solid colour the ring has the colour of the text there. What floats over a picture or over the page (the arrows of a carousel, the button on an image, a floating button) has a line of the surface's colour beside its ring, so the ring stands out from any picture. For a control of your own there, write <code>box-shadow: var(--pm-ring-band)</code> in its <code>:focus-visible</code> rule. A box that scrolls keeps room inside its edges for the ring of what is at them (<code>--pm-ring-room</code>), so no ring is cut. What fills its box, such as a row, a tab, the heading of an accordion or a list that scrolls, has the ring inside it. A field with buttons in it has the ring while its text has the focus, and a button in it has its own. What only a script focuses, an element with{' '}<code>tabindex="-1"</code>{' '}that is not a control (a page's title or main after a client-side page change, the target of a skip link), shows the ring after the keyboard and not after a click: the elements note how the page was last used on{' '}<code>&lt;html data-pm-input="keyboard|pointer"&gt;</code>, kept for the tab's next page. Without script the browser's own{' '}<code>:focus-visible</code>{' '}decides.</p></>
  )
}
