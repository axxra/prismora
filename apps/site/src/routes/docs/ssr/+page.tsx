import { REPO_URL } from '@prismora/elements/version'
import { Code } from '#lib/components/Code.tsx'

export default function SsrPage() {
  return (
    <><h1>Server rendering</h1>
<p class="pm-lead">What happens to Prismora in Next.js, Nuxt, SvelteKit, SolidStart, Astro and other frameworks that render on a server.</p>
<h2 id="how">How it works by default</h2>
<ol><li><strong>On the server</strong>{' '}your framework writes the element as a tag with its attributes and children:{' '}<code>&lt;pm-button variant="soft"&gt;Save&lt;/pm-button&gt;</code>. Importing a Prismora package on the server is safe: nothing touches{' '}<code>window</code>{' '}or{' '}<code>document</code>{' '}at import, and elements are registered only where{' '}<code>customElements</code>{' '}exists.</li>
<li><strong>In the browser</strong>{' '}the stylesheet arrives with the page, so tokens, theme, layout classes and the text are right at first paint.</li>
<li><strong>When the script runs</strong>{' '}each element is upgraded: it builds its inner structure and becomes interactive. Your framework hydrates around it without touching that structure.</li></ol>
<p>
Every release is checked for this: each entry of each published package is imported in plain Node, without a DOM,
  before it can be published, and the reference apps for Next.js, Nuxt, SvelteKit and Astro are built and driven in a
  browser.
</p>
<h2 id="first-paint">First paint without jumps</h2>
<p>Before upgrade the browser can show the children of a custom element. Keep the layout stable as the script arrives.</p>
<ul><li><strong>Load the CSS in the document head</strong> so the server HTML has styles at first paint. Use <code>@prismora/elements/css/foundation.css</code> for the default theme, or <code>@prismora/elements/css/foundation-core.css</code> followed by your complete generated theme. <code>prismora init</code> sets this up for your framework.</li>
<li><strong>Layout comes from classes</strong>{' '}(<code>pm-stack</code>,{' '}<code>pm-grid</code>,{' '}<code>pm-app</code>), which need no script. The app shell is laid out by CSS before any element is defined.</li>
<li><strong>Overlays stay out of the page.</strong>{' '}The content of a dialog, drawer, menu, popover, tooltip or command palette is hidden by the stylesheet until its element is defined, so it never flashes in the page.</li>
<li><strong>Keep essential content available.</strong> Use a native link or submit button for actions that must work before scripts arrive. Give larger elements a stable minimum height.</li></ul>
<h2 id="fallback">A chart before registration</h2>
<p>Render a short description from the same data as the chart. If the script is late or fails to download, the text remains visible. On upgrade, <code>pm-chart</code> draws the chart and its accessible data table in a shadow root. It has no default slot, so the fallback text stops displaying.</p>
<Code code={`<pm-chart class="orders" type="bar" label="Orders"
  labels="Mon,Tue" values="8,13" height="240">
  <p>Orders rose from 8 on Monday to 13 on Tuesday.</p>
</pm-chart>`} />
<Code lang="css" code={`.orders { display: block; min-block-size: 240px; }`} />
<Code code={`import '@prismora/elements/chart'`} />
<p>Check the element’s slots before using this pattern. Children in a default slot remain visible after upgrade. Keep a summary outside the element when it should always be available. Test with scripts blocked and on a slow first visit.</p>
<h2 id="theme">The theme without a flash</h2>
<p>
The server cannot know whether the visitor chose dark mode. The no-flash script reads the saved choice and sets the
  attributes on{' '}<code>&lt;html&gt;</code>{' '}before the first paint. It must be an inline script in{' '}<code>&lt;head&gt;</code>,
  not a module and not deferred.
</p>
<Code code={`import { noFlashScript } from '@prismora/elements/theme';

// Next.js (app/layout.tsx): suppressHydrationWarning because the script changes <html> before hydration.
<html lang="en" suppressHydrationWarning>
  <head><script dangerouslySetInnerHTML={{ __html: noFlashScript }} /></head>
  <body>{children}</body>
</html>`} />
<p>The{' '}<a href="/docs/frameworks">framework guide</a>{' '}shows the same for Nuxt, SvelteKit, SolidStart and Astro;{' '}<code>prismora init</code>{' '}writes it for you.</p>
<h2 id="browser-only">Code that must run in the browser</h2>
<p>Element imports and wrappers are safe everywhere. These three are for the browser, so call them where your framework runs client code:</p>
<table class="pm-table"><thead><tr><th>Call</th><th>Why</th><th>Where</th></tr></thead>
<tbody><tr><td><code>new ThemeController()</code></td><td>Reads{' '}<code>localStorage</code>{' '}and the system colour scheme</td><td rowspan={3}><code>useEffect</code>{' '}(React),{' '}<code>onMounted</code>{' '}or a{' '}<code>.client</code>{' '}plugin (Vue, Nuxt),{' '}<code>onMount</code>{' '}(Svelte, Solid),{' '}<code>afterNextRender</code>{' '}(Angular), a client{' '}<code>&lt;script&gt;</code>{' '}(Astro)</td></tr>
<tr><td><code>toast()</code>,{' '}<code>confirm()</code></td><td>Create elements in the document</td></tr>
<tr><td>Element methods (<code>dialog.show()</code>)</td><td>Exist once the element is defined</td></tr></tbody></table>
<p><code>registerIcons()</code>{' '}may run on the server too (it only fills a list), but the icons are needed in the browser, so register them in a module the client loads.</p>
<Code code={`// Wait for an element before calling its methods, wherever the code runs first.
await customElements.whenDefined('pm-dialog');
document.querySelector('pm-dialog').show();`} />
<h2 id="frameworks">Notes per framework</h2>
<table class="pm-table"><thead><tr><th>Framework</th><th>Note</th></tr></thead>
<tbody><tr><td>Next.js, React Router, TanStack Start</td><td><code>@prismora/elements/react</code>{' '}components are client components (<code>'use client'</code>{' '}is in the package). In a server component, write the tag (<code>&lt;pm-card&gt;</code>) or import the wrapper in a client component.</td></tr>
<tr><td>Nuxt, Vue</td><td>Tell the compiler that{' '}<code>pm-</code>{' '}tags are custom elements (<code>isCustomElement</code>);{' '}<code>init</code>{' '}sets it.</td></tr>
<tr><td>SvelteKit</td><td>Import the wrappers or register individual elements from the layout that uses them.</td></tr>
<tr><td>SolidStart</td><td>Import the elements in{' '}<code>entry-client.tsx</code>.</td></tr>
<tr><td>Astro</td><td>Import elements in a{' '}<code>&lt;script&gt;</code>{' '}of the layout; the no-flash script needs{' '}<code>is:inline</code>.</td></tr>
<tr><td>Angular</td><td>Add{' '}<code>CUSTOM_ELEMENTS_SCHEMA</code>{' '}to components that use{' '}<code>pm-</code>{' '}tags.</td></tr></tbody></table>
<h2 id="declarative-shadow-dom">Optional declarative shadow DOM</h2>
<p>For a Lit template, the server can send the styled contents of <code>pm-alert</code>, <code>pm-button</code> and <code>pm-progress</code> in the initial HTML. The browser parses each shadow root before JavaScript arrives. Hydration connects the existing controls to their listeners. This option adds HTML and inline shadow styles per instance. Use it where early visibility matters and your style policy permits those styles.</p>
<p>Install the optional <a href="https://lit.dev/docs/ssr/server-usage/">Lit Labs server renderer</a> and its <a href="https://lit.dev/docs/ssr/client-usage/">hydration support</a> in the app using them. These experimental packages are separate from the default Prismora install.</p>
<Code code={`bun add lit@3 @lit-labs/ssr@4 @lit-labs/ssr-client@1`} />
<p>Copy the <a href={`${REPO_URL}/blob/main/tests/ssr/server.mts`}>server helper</a> to your server entry directory. It limits shadow rendering to those three classes, even when another route imports more elements. It marks their hosts with <code>data-pm-ssr</code> so the button’s pre-upgrade sizing rules do not add a second box. Keep that marker off ordinary light DOM tags.</p>
<Code code={`// Server only
import { renderFragment } from './server.mts';
import { html } from 'lit';

export function status(label: string, value: number) {
  return renderFragment(html\`
    <pm-progress label=\${label} value=\${value} show-value></pm-progress>
    <pm-button variant="soft" href="/files">Files</pm-button>
  \`);
}`} />
<p>Await the fragment and include it in the original HTML response. Use a trusted template with escaped bindings for text. Validate link destinations separately. Keep Lit’s comments and template attributes intact through HTML minification and caching. Insert the document through the browser’s HTML parser. Assigning the string to <code>innerHTML</code> does not attach declarative roots.</p>
<Code code={`// Browser module, loaded after parsing
import '@lit-labs/ssr-client/lit-element-hydrate-support.js';
import '@prismora/elements/button';
import '@prismora/elements/progress';`} />
<p>Load hydration support before any module imports Lit or registers the elements. Deduplicate Lit in the browser bundle, use matching builds and give both sides the same initial attributes, icons and translated labels. Pass any theme defaults that affect markup explicitly. If Lit will update the outer template too, call its <code>hydrate()</code> with the original template and data before the first client render.</p>
<p>The <a href={`${REPO_URL}/tree/main/tests/ssr`}>browser check</a> compares the original shadow nodes and their dimensions before and after upgrade, then tests clicks and progress updates. Keep browser-only actions as native links or form controls when they must work without scripts.</p>
<h2 id="limits">Other components</h2>
<p>Components that query children, measure layout or need browser APIs still use the default upgrade path. For example, <code>pm-card</code> checks which slots are populated in the browser. Keep essential text in its children. For a data table that must be readable before scripts load, render the rows as ordinary HTML with <code>&lt;table class="pm-table"&gt;</code>.</p>
<p>Problems with hydration warnings or{' '}<code>window is not defined</code>? See{' '}<a href="/docs/troubleshooting#ssr">troubleshooting</a>.</p></>
  )
}
