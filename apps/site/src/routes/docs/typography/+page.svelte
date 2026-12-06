<script lang="ts">
  import Code from '#lib/components/Code.svelte';
  import { FONT_PAIRINGS, typeScale } from '@prismora/tokens';

  const pairings = Object.entries(FONT_PAIRINGS);
  const SIZES = Object.keys(typeScale());
  let font = $state('inter');
  let size = $state('md');
  let measure = $state('normal');
</script>



<h1>Typography &amp; fonts</h1>
<p class="lead">A fluid type scale, self-hosted open-licence fonts, one-attribute font pairings, long-form prose styling and text utilities. All of it is tokens, so a theme or a single attribute changes it everywhere.</p>

<h2>Fonts</h2>
<p><code>@prismora/fonts</code> ships 12 variable fonts under the SIL Open Font License, served from your own site (no third-party requests). Each file uses <code>unicode-range</code>, so a page downloads only the character subsets it shows. Without any font import, every pairing falls back to the device's system fonts.</p>
<Code code={`bun add @prismora/fonts

// every font of one pairing
import '@prismora/fonts/pairing-inter.css';
// or single fonts
import '@prismora/fonts/fraunces';
import '@prismora/fonts/jetbrains-mono';`} />

<h2>Pairings</h2>
<p>A pairing sets four families at once: <code>--pm-font-sans</code> (UI), <code>--pm-font-display</code> (headings), <code>--pm-font-serif</code> and <code>--pm-font-mono</code>, plus <code>--pm-font-body</code> for long-form reading text. Apply it with <code>data-font</code> on any element (the whole page, one section or one card), set <code>typography.font</code> in your theme, or let people pick one: <code>ThemeController.set(&#123; font &#125;)</code> saves it and restores it before first paint. Try <em>Font</em> in the display settings (gear icon, top right).</p>
<div class="pairs">
  {#each pairings as [id, p]}
    <figure class="pair" data-font={id}>
      <span class="pm-eyebrow">{id}</span>
      <p class="pm-heading pm-text-2xl">{p.label}: Quick brown fox</p>
      <p class="pm-font-body">{p.description} The five boxing wizards jump quickly — 0123456789.</p>
      <code class="pm-font-mono">const total = items.reduce(sum, 0);</code>
    </figure>
  {/each}
</div>
<Code code={`<html data-font="editorial">            <!-- whole page -->
<section data-font="friendly">…</section> <!-- just this area -->`} />
<Code code={`defineTheme({ seed: '#7c5cff', typography: { font: 'grotesk', scale: 1.25 } });
// or your own families (override the pairing)
defineTheme({ seed: '#7c5cff', typography: { sans: "'Your Sans', system-ui, sans-serif", display: "'Your Display', serif" } });`} />

<h2>Type scale</h2>
<p>Nine steps from a modular ratio (<code>typography.scale</code>, default 1.2). Sizes are fluid: the larger steps shrink smoothly on small screens, so headings never overflow a phone. Everything is in <code>rem</code>, so the user's browser text size and the <em>Text size</em> display setting (<code>data-text-size="sm|lg|xl"</code>) scale type, spacing and controls together.</p>
<div class="scale">
  {#each [...SIZES].reverse() as s}
    <div class="row"><code>--pm-font-size-{s}</code><span style="font-size: var(--pm-font-size-{s}); line-height: 1.15">Aa Prismora</span></div>
  {/each}
</div>

<h2 id="prose">Prose</h2>
<p>Put <code>class="pm-prose"</code> on Markdown or CMS output. It styles headings, paragraphs, lists, quotes, code, tables, figures and more with a readable line length, using the pairing's body font (serif for <em>editorial</em>). <code>data-size="sm|lg"</code> and <code>data-measure="narrow|wide|none"</code> adjust it.</p>
<div class="pm-cluster controls">
  <label>Font <select class="pm-select" data-size="sm" bind:value={font}>{#each pairings as [id, p]}<option value={id}>{p.label}</option>{/each}</select></label>
  <label>Size <select class="pm-select" data-size="sm" bind:value={size}><option value="sm">sm</option><option value="md">md</option><option value="lg">lg</option></select></label>
  <label>Measure <select class="pm-select" data-size="sm" bind:value={measure}><option>narrow</option><option>normal</option><option>wide</option></select></label>
</div>
<article class="pm-prose sample" data-font={font} data-size={size === 'md' ? undefined : size} data-measure={measure === 'normal' ? undefined : measure}>
  <h2>Designing with one seed</h2>
  <p class="lead">Every colour, surface and font in a Prismora theme flows from a handful of decisions.</p>
  <p>Good typography is mostly <strong>rhythm</strong>: consistent line height, a comfortable <a href="#prose">line length</a> and clear contrast between levels. Inline <code>code</code>, <kbd>Ctrl</kbd> + <kbd>K</kbd> and <mark>highlights</mark> keep their own voice.</p>
  <blockquote>Type is a beautiful group of letters, not a group of beautiful letters.</blockquote>
  <h3>What you get</h3>
  <ul><li>Fluid sizes that adapt to the screen</li><li>Variable fonts with every weight in one file</li><li>Pairings you can switch per page or per section</li></ul>
  <pre><code>import '@prismora/fonts/pairing-editorial.css';</code></pre>
  <table class="pm-table"><thead><tr><th>Token</th><th>Value</th></tr></thead><tbody><tr><td>--pm-measure-normal</td><td>65ch</td></tr><tr><td>--pm-line-height-relaxed</td><td>1.65</td></tr></tbody></table>
</article>

<h2>Utilities</h2>
<table class="pm-table">
  <thead><tr><th>Class</th><th>Does</th></tr></thead>
  <tbody>
    <tr><td><code>.pm-font-sans | serif | display | mono | body</code></td><td>Family by role</td></tr>
    <tr><td><code>.pm-text-xs … .pm-text-5xl</code></td><td>Size from the scale</td></tr>
    <tr><td><code>.pm-display, .pm-heading, .pm-lead, .pm-eyebrow, .pm-caption</code></td><td>Text styles by look, independent of h1–h6</td></tr>
    <tr><td><code>.pm-weight-regular | medium | semibold | bold</code>, <code>.pm-italic</code></td><td>Weight and style</td></tr>
    <tr><td><code>.pm-leading-tight | snug | normal | relaxed</code>, <code>.pm-tracking-tight | wide</code>, <code>.pm-uppercase</code></td><td>Line height and letter spacing</td></tr>
    <tr><td><code>.pm-text-start | center | end</code>, <code>.pm-text-accent | success | warning | danger</code>, <code>.pm-muted</code></td><td>Alignment and colour</td></tr>
    <tr><td><code>.pm-truncate</code>, <code>.pm-line-clamp</code> (<code>--pm-lines</code>), <code>.pm-balance</code>, <code>.pm-pretty</code>, <code>.pm-nowrap</code>, <code>.pm-measure</code></td><td>Wrapping and overflow</td></tr>
    <tr><td><code>.pm-tabular</code>, <code>.pm-slashed-zero</code></td><td>Number styles for tables and figures</td></tr>
  </tbody>
</table>
<p>Tokens: <code>--pm-font-*</code>, <code>--pm-font-size-*</code>, <code>--pm-font-weight-*</code>, <code>--pm-line-height-*</code>, <code>--pm-tracking-*</code>, <code>--pm-measure-*</code>. CSS-only projects can import just <code>@prismora/css/typography.css</code>.</p>

<style>
  .pairs { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 17rem), 1fr)); gap: var(--pm-space-3); }
  .pair { margin: 0; display: grid; gap: var(--pm-space-2); padding: var(--pm-space-4); border: var(--pm-border-width, 1px) solid var(--pm-sf-border); border-radius: var(--pm-radius-lg); background: var(--pm-sf-image), var(--pm-sf-bg); box-shadow: var(--pm-sf-shadow); -webkit-backdrop-filter: var(--pm-sf-backdrop); backdrop-filter: var(--pm-sf-backdrop); min-inline-size: 0; }
  .pair p { margin: 0; }
  .pair code { background: none; padding: 0; font-size: var(--pm-font-size-sm); overflow-wrap: anywhere; }
  .scale { display: grid; gap: var(--pm-space-2); }
  .row { display: grid; grid-template-columns: 11rem minmax(0, 1fr); align-items: baseline; gap: var(--pm-space-3); overflow: hidden; }
  .row span { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  @media (width < 40rem) { .row { grid-template-columns: minmax(0, 1fr); gap: 0; } }
  .controls label { display: grid; gap: 2px; font-size: var(--pm-font-size-xs); color: var(--pm-color-fg-muted); }
  .sample { padding: var(--pm-space-6); border: var(--pm-border-width, 1px) dashed var(--pm-sf-control-border); border-radius: var(--pm-radius-lg); }
</style>
