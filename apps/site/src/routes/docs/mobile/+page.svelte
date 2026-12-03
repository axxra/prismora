<script lang="ts">
  import Code from '$lib/components/Code.svelte';
</script>

<svelte:head><title>Mobile — Prismora</title></svelte:head>

<h1>Mobile</h1>
<p class="lead">One markup for phone and desktop. Every component is responsive by default; turn on <code>mobile</code> to get native-style patterns on phones (bottom sheets, swipe to close, a bottom tab bar). It is all web: no native code, no second set of components.</p>

<h2>Two modes</h2>
<table>
  <thead><tr><th></th><th>Responsive web (default)</th><th><code>mobile</code> on</th></tr></thead>
  <tbody>
    <tr><td>Date, time, colour pickers</td><td>Dropdown kept inside the screen</td><td>Bottom sheet, swipe down to close</td></tr>
    <tr><td>Dialog</td><td>Centred, fits the width</td><td>Bottom sheet (<code>mobile-variant="center"</code> or <code>"fullscreen"</code> to change)</td></tr>
    <tr><td>Menu, context menu</td><td>Anchored popover</td><td>Action sheet with large rows; long-press opens context menus</td></tr>
    <tr><td>Nav</td><td>Sidebar</td><td>Bottom tab bar; parents open a sheet (<code>mobile-variant="sidebar" | "none"</code>)</td></tr>
    <tr><td>Data table</td><td colspan="2">Rows become labelled cards in narrow containers (<code>stack="never"</code> keeps scrolling)</td></tr>
    <tr><td>Pagination</td><td colspan="2">Collapses to ‹ 5 / 20 › on phones</td></tr>
    <tr><td>Command palette</td><td colspan="2">Full-width top sheet so the keyboard never covers results</td></tr>
    <tr><td>Toasts</td><td colspan="2">Centred and full width on phones, swipe sideways to dismiss, sit above a tab bar</td></tr>
    <tr><td>Controls</td><td colspan="2">Touch targets ≥ 44 px and 16 px input text on touch screens (no iOS zoom); safe-area insets respected</td></tr>
  </tbody>
</table>

<h2>Turn it on</h2>
<p>The nearest <code>mobile</code> attribute wins, through shadow roots. Use <code>mobile="false"</code> to opt one area or component out.</p>
<Code code={`<!-- whole app -->
<html mobile>

<!-- one area -->
<section mobile> … </section>

<!-- one component -->
<pm-date-picker mobile label="Date"></pm-date-picker>
<pm-dialog mobile="false" heading="Always centred"></pm-dialog>`} />
<Code code={`import { setMobile } from '@prismora/elements';
setMobile(true); // same as <html mobile>`} />
<p>Add <code>viewport-fit=cover</code> to your viewport meta tag so the safe-area insets (<code>--pm-safe-top</code>, <code>--pm-safe-bottom</code>…) are available. A bottom tab bar publishes its height as <code>--pm-bottom-inset</code> on the root; use it for page padding or floating buttons.</p>

<h2>Cost</h2>
<p>Mobile mode adds no separate components. The sheet helper (swipe and positioning) is about 1 KB gzip and is shared by the overlay components that use it; components that don't open overlays never import it.</p>
