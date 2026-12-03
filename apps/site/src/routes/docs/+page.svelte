<script lang="ts">
  import Code from '$lib/components/Code.svelte';
</script>

<svelte:head><title>Getting started — Prismora</title></svelte:head>

<h1>Getting started</h1>
<p class="lead">Prismora has three layers. Use as many as you need.</p>

<table>
  <thead><tr><th>Layer</th><th>Package</th><th>What it gives you</th></tr></thead>
  <tbody>
    <tr><td>CSS</td><td><code>@prismora/css</code></td><td>Tokens, themes, surfaces and a class/attribute API for every component. Zero JavaScript, SSR-safe.</td></tr>
    <tr><td>Elements</td><td><code>@prismora/elements</code></td><td>Interactive web components (<code>&lt;pm-dialog&gt;</code>, <code>&lt;pm-tabs&gt;</code>, form controls…) that work in any framework.</td></tr>
    <tr><td>Wrappers</td><td><code>@prismora/react</code>, <code>vue</code>, <code>svelte</code>, <code>solid</code>, <code>angular</code></td><td>Typed components, camelCase events and two-way binding, generated from one manifest.</td></tr>
    <tr><td>Theme</td><td><code>@prismora/theme</code></td><td><code>defineTheme()</code>, the CSS compiler, exporters and the runtime theme switcher.</td></tr>
  </tbody>
</table>

<h2>1. Install</h2>
<Code code={`bun add @prismora/css @prismora/elements
# or: npm i / pnpm add / yarn add`} />

<h2>2. Load the foundation, then import what you use</h2>
<Code code={`import '@prismora/css/foundation.css';  // tokens, default theme, base styles (≈7 KB gzip)
import '@prismora/elements/card';       // each import registers one element
import '@prismora/elements/input';      // and brings that element's own CSS
import '@prismora/elements/button';`} />
<p>Your bundle contains only the elements you import. Framework wrappers do this for you: <code>import {'{'} Button {'}'} from '@prismora/react'</code> ships only the button. For quick prototypes, <code>import '@prismora/css'</code> and <code>import '@prismora/elements/define'</code> load everything.</p>

<h2>3. Use it</h2>
<Code code={`<pm-card heading="Welcome" surface="glass">
  <pm-input label="Email" type="email" name="email" required></pm-input>
  <pm-button slot="footer">Continue</pm-button>
</pm-card>

<!-- Or zero-JS markup with the CSS class API -->
<button class="pm-button" data-variant="soft" data-tone="success">Save</button>`} />

<h2>4. Make it yours</h2>
<p>Pick a brand colour in the <a href="/generator">theme generator</a>, or generate a theme in code:</p>
<Code code={`// prismora.theme.ts
import { defineTheme } from '@prismora/theme';

export default defineTheme({
  seed: '#7c5cff',
  harmony: 'analogous',
  surface: 'glass',
  radius: 'rounded',
  themes: { midnight: { seed: '#8b5cf6', scheme: 'dark' } },
  components: { button: { variant: 'soft' } },
});`} />
<Code code={`bunx prismora theme build prismora.theme.ts -o src/prismora.theme.css`} />

<h2>Prevent theme flashing</h2>
<p>Inline the no-flash script in <code>&lt;head&gt;</code> so the saved mode and theme apply before the first paint:</p>
<Code code={`import { noFlashScript } from '@prismora/theme';
// <script>{noFlashScript}<\/script> in your document head`} />

<h2>Shared control API</h2>
<p>Every component accepts the same design attributes, so humans and AI agents only need to learn them once:</p>
<table>
  <thead><tr><th>Attribute</th><th>Values</th></tr></thead>
  <tbody>
    <tr><td><code>variant</code></td><td>solid · soft · outline · ghost · link</td></tr>
    <tr><td><code>tone</code></td><td>accent · secondary · neutral · success · warning · danger · info</td></tr>
    <tr><td><code>size</code></td><td>xs · sm · md · lg · xl</td></tr>
    <tr><td><code>surface</code></td><td>flat · outline · gradient · glass · neumorphic</td></tr>
    <tr><td><code>radius</code></td><td>none · sharp · rounded · soft · pill</td></tr>
    <tr><td><code>density</code></td><td>compact · comfortable · spacious</td></tr>
    <tr><td><code>motion</code></td><td>none · reduced · full</td></tr>
  </tbody>
</table>
<p><code>tone</code>, <code>surface</code>, <code>radius</code>, <code>density</code> and <code>motion</code> are <em>contextual</em>: set them on any ancestor (as <code>data-*</code>) and every descendant follows, with the nearest setting winning.</p>
