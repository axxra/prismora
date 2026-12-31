import { REPO_URL } from '@prismora/elements/version'
import { Code } from '#lib/components/Code.tsx'

export default function DocsPage() {
  return (
    <><h1>Getting started</h1>
<p class="pm-lead">Prismora comes in four parts. Use as many as you need.</p>
<table class="pm-table"><thead><tr><th>Layer</th><th>Package</th><th>What it gives you</th></tr></thead>
<tbody><tr><td>CSS</td><td><code>@prismora/elements/css</code></td><td>Tokens, themes, surfaces and a class/attribute API for every component. Zero JavaScript, SSR-safe.</td></tr>
<tr><td>Elements</td><td><code>@prismora/elements</code></td><td>Interactive web components (<code>&lt;pm-dialog&gt;</code>,{' '}<code>&lt;pm-tabs&gt;</code>, form controls…) that work in any framework.</td></tr>
<tr><td>Wrappers</td><td><code>@prismora/elements/react</code>,{' '}<code>vue</code>,{' '}<code>svelte</code>,{' '}<code>solid</code>,{' '}<code>angular</code></td><td>Typed components, camelCase events and two-way binding, generated from one manifest.</td></tr>
<tr><td>Theme</td><td><code>@prismora/elements/theme</code></td><td><code>defineTheme()</code>, the CSS compiler, exporters and the runtime theme switcher.</td></tr></tbody></table>
<h2 id="quick-start">Quick start</h2>
<p>In your project folder, run:</p>
<Code code={`npx @prismora/cli init     # or: bunx / pnpm dlx / yarn dlx @prismora/cli init`} label="Terminal" />
<p>It detects your framework and package manager, asks a few questions with sensible defaults, shows every file it will change, and waits for your confirmation:</p>
<Code code={`Prismora init · detected Next.js (pnpm)

✔ Which framework does this project use? Next.js
✔ Brand colour (any CSS colour) #0ea5e9
✔ Surface style Glass
✔ Corners Rounded
✔ Density Comfortable
✔ Fonts Inter
✔ Default colour mode Follow the system
✔ On phones Native feel
✔ Where should the theme CSS go? src/app/prismora.theme.css
✔ Add the imports and no-flash script to your app files? Yes
✔ Install the packages with pnpm? Yes
✔ Add Prismora notes to AGENTS.md for AI coding agents? Yes
✔ Set up the Prismora MCP server for Claude Code

Changes:
  + prismora.theme.ts                  theme config (edit it, then run prismora theme build)
  + src/app/prismora.theme.css         generated theme CSS
  + prismora.json                      project settings for prismora add
  ~ src/app/layout.tsx                 Prismora styles and no-flash script in the root layout
  + AGENTS.md                          notes for AI coding agents
  + .mcp.json                          Prismora MCP server for AI agents

✔ Write 6 files? Yes`} label="Example session" />
<p>Running it again is safe: nothing is imported or injected twice. It supports Next.js, React, Nuxt, Vue, SvelteKit, Svelte, Solid, Astro, Angular and plain HTML, and each has a{' '}<a href={`${REPO_URL}/tree/main/examples`}>reference app</a>{' '}showing the result. Then start from a template:</p>
<Code code={`npx @prismora/cli add dashboard --write   # into your routes folder, in your framework's syntax
npx @prismora/cli list patterns            # every template`} />
<h3 id="in-ci-scripts-and-ai-agents">In CI, scripts and AI agents</h3>
<p>Pass answers as flags to skip the questions.{' '}<code>--yes</code>{' '}is required where there is no terminal to confirm on: without it{' '}<code>init</code>{' '}prints the plan, writes nothing and exits with code 1.{' '}<code>--json</code>{' '}prints a machine-readable result;{' '}<code>--dry-run</code>{' '}shows the changes without writing.</p>
<Code code={`npx @prismora/cli init --yes --framework nuxt --seed "#16a34a" --surface flat --radius 12 \\
  --density 0.9 --font figtree --mode system --mobile native --no-install --mcp cursor --json`} />
<table class="pm-table"><thead><tr><th>Flag</th><th>Values</th></tr></thead>
<tbody><tr><td><code>--framework</code></td><td>fyrqo · next · react-router · tanstack-start · react · preact · nuxt · vue · sveltekit · svelte · solid-start · solid · qwik · astro · angular · lit · html</td></tr>
<tr><td><code>--seed</code></td><td>any CSS colour</td></tr>
<tr><td><code>--surface</code></td><td>as in the theme config</td></tr>
<tr><td><code>--radius</code>{' '}·{' '}<code>--density</code></td><td>numbers: the base corner radius in pixels · the density, 1 as designed</td></tr>
<tr><td><code>--font</code></td><td>system · inter · figtree · jakarta · manrope · grotesk · friendly · editorial</td></tr>
<tr><td><code>--mode</code>{' '}·{' '}<code>--mobile</code></td><td>system · light · dark &nbsp;/&nbsp; native · web</td></tr>
<tr><td><code>--css</code></td><td>where to write the theme CSS</td></tr>
<tr><td><code>--no-install</code>{' '}·{' '}<code>--no-wire</code>{' '}·{' '}<code>--agents</code>{' '}·{' '}<code>--mcp</code></td><td>skip installing · skip editing app files · add AGENTS.md notes · claude, cursor or vscode</td></tr></tbody></table>
<p>Every option, and the other commands (<code>theme</code>,{' '}<code>add</code>,{' '}<code>doctor</code>,{' '}<code>update</code>…), are in the{' '}<a href="/docs/cli">CLI reference</a>.</p>
<h2 id="or-set-it-up-by-hand">Or set it up by hand</h2>
<p>These are the steps{' '}<code>init</code>{' '}performs. The{' '}<a href="/docs/frameworks">framework guide</a>{' '}shows where each piece goes.</p>
<h3 id="1-install">1. Install</h3>
<Code code={`npm install @prismora/elements
# one package: the elements, the CSS, the theme engine and every framework wrapper (@prismora/elements/react, /vue, /svelte, /solid, /angular)`} />
<h3 id="2-load-the-foundation-then-import-what-you-use">2. Load the foundation, then import what you use</h3>
<Code code={`import '@prismora/elements/css/foundation.css';  // tokens, default theme, base styles (≈24 KB gzip)
import '@prismora/elements/card';       // each import registers one element
import '@prismora/elements/input';      // and brings that element's own CSS
import '@prismora/elements/button';
// Only for plain markup with the class .pm-button:
import '@prismora/elements/css/components/button.css';`} />
<p>Your bundle contains only the elements you import. Framework wrappers do this for you:{' '}<code>import{' '}{'{'}{' '}Button{' '}{'}'}{' '}from '@prismora/elements/react'</code>{' '}ships only the button. For quick prototypes,{' '}<code>import '@prismora/elements/css'</code>{' '}and{' '}<code>import '@prismora/elements/define'</code>{' '}load everything.</p>
<h3 id="3-use-it">3. Use it</h3>
<Code code={`<pm-card heading="Welcome" surface="glass">
  <pm-input label="Email" type="email" name="email" required></pm-input>
  <pm-button slot="footer">Continue</pm-button>
</pm-card>

<!-- Or zero-JS markup with the CSS class API -->
<button class="pm-button" data-variant="soft" data-tone="success">Save</button>`} />
<h3 id="4-make-it-yours">4. Make it yours</h3>
<p>Pick a brand colour in the{' '}<a href="/generator">theme generator</a>, or generate a theme in code:</p>
<Code code={`// prismora.theme.ts
import { defineTheme } from '@prismora/elements/theme';

export default defineTheme({
  seed: '#7c5cff',
  harmony: 'analogous',
  surface: 'glass',
  radius: 12,           // the base corner radius in pixels; surfaces, controls and chips follow
  themes: { midnight: { seed: '#8b5cf6', scheme: 'dark' } },
  components: { button: { variant: 'soft' } },
});`} />
<Code code={`npx @prismora/cli theme build prismora.theme.ts -o src/prismora.theme.css`} />
<p>For a smaller base with a complete custom theme, load <code>@prismora/elements/css/base.css</code> before
your generated theme and import only the elements you use. It keeps the reset, focus and accessibility rules,
motion, surface helpers and tones. For classes in your own markup, add <code>@prismora/elements/css/layout.css</code> (layout helpers)
or <code>@prismora/elements/css/typography.css</code> (prose). Fonts are separate. A page with classes and no elements needs only
<a href="/docs/theming#stylesheets"><code>base-classes.css</code></a>, a third of it.</p>
<p>When you load this complete theme, switch the base import in step 2 to <code>@prismora/elements/css/foundation-core.css</code>, then import your <code>prismora.theme.css</code>. See <a href="/docs/theming#stylesheets">the stylesheet guide</a> for plain HTML and partial themes.</p>
<OwnStyles />
<p>Next, check <a href="/docs/mobile">phone layouts</a>, set <a href="/docs/localization">component languages</a> and run <a href="/docs/cli"><code>prismora doctor --imports</code></a> before changing registrations.</p>
<h2 id="prevent-theme-flashing">Prevent theme flashing</h2>
<p>Inline the no-flash script near the top of{' '}<code>&lt;head&gt;</code>{' '}(after{' '}<code>&lt;meta charset&gt;</code>) so the saved mode, theme and phone layout apply before the first paint. It must be inline, not a module or deferred script:</p>
<Code code={`import { noFlashScript } from '@prismora/elements/theme';
// <script>{noFlashScript}<\/script> in your document head`} />
<p>Problems? See{' '}<a href="/docs/troubleshooting">Troubleshooting and FAQ</a>.</p>
<h2 id="shared-control-api">Shared control API</h2>
<p>Check the <a href="/components">component reference</a> for each tag’s supported attributes, properties and values. For example, <code>pm-card</code> accepts <code>size="sm"</code> or <code>size="md"</code>. Use <code>variant</code> on <a href="/components/button">buttons</a>. The table lists common choices across the library.</p>
<table class="pm-table"><thead><tr><th>Attribute</th><th>Values</th></tr></thead>
<tbody><tr><td><code>variant</code></td><td>solid · soft · outline · ghost · link</td></tr>
<tr><td><code>tone</code></td><td>accent · secondary · neutral · success · warning · danger · info</td></tr>
<tr><td><code>size</code></td><td>xs · sm · md · lg · xl</td></tr>
<tr><td><code>surface</code></td><td>flat · outline · gradient · glass · neumorphic</td></tr>
<tr><td><code>radius</code></td><td>none · sharp · rounded · soft · pill (deprecated: set the number,{' '}<code>style="--pm-radius: 12px"</code>)</td></tr>
<tr><td><code>density</code></td><td>compact · comfortable · spacious (deprecated:{' '}<code>style="--pm-density: 0.9"</code>)</td></tr>
<tr><td><code>motion</code></td><td>none · reduced · full</td></tr></tbody></table>
<p><code>tone</code>,{' '}<code>surface</code>,{' '}<code>radius</code>,{' '}<code>density</code>{' '}and{' '}<code>motion</code>{' '}are contextual. Set them on an ancestor with <code>data-*</code>. Elements that support the setting inherit the nearest value. For the corners and the density of a section, write the numbers with <a href="/docs/theming#parameters"><code>data-tune</code></a>: <code>{'<section data-tune style="--pm-radius: 12px">'}</code>.</p></>
  )
}

function OwnStyles() {
  return (
    <><h3 id="your-own-styles">5. Add your own styles</h3>
<p>Every rule of Prismora is in a cascade layer, and CSS outside a layer goes over all of them, however short its selector. So the place of a rule depends on what it is for:</p>
<Code code={`/* app.css, loaded after the Prismora styles */

/* Rules for bare elements: over Prismora's reset, under its components.
   Outside a layer, this link colour would also paint every <a class="pm-button">. */
@layer pm.base {
  h2 { margin-block: 2rem 1rem; }
  a { color: var(--pm-color-secondary-text); }
}

/* Your own classes, and changes to one component: outside a layer, over everything. */
.hero { padding-block: var(--pm-space-12); }
.checkout .pm-button { inline-size: 100%; }`} lang="css" label="app.css" />
<p>Use the <code>--pm-*</code> tokens for colours, spacing and corners, and your rules follow the theme and the mode. With Tailwind CSS, add <a href="/docs/troubleshooting#using-prismora-with-tailwind-css">its layer order</a> first.</p></>
  )
}
