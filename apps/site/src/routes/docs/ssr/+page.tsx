import { REPO_URL } from '@prismora/elements/version'
import { Code } from '#lib/components/Code.tsx'

export default function SsrPage() {
  return (
    <><h1>Server rendering</h1>
<p class="pm-lead">What happens to Prismora in Next.js, Nuxt, SvelteKit, SolidStart, Astro and other frameworks that render on a server.</p>
<h2 id="how">How it works</h2>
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
<h2 id="limits">What is not rendered on the server</h2>
<p>
The inside of an element (its shadow DOM) is built in the browser. Text you pass as children or attributes is in the
  HTML and readable by search engines; what an element draws from data (the rows of{' '}<code>pm-data-table</code>, a
  chart) appears after its script runs. For content that must be in the HTML, render it as children or as plain HTML
  with the CSS classes (<code>&lt;table class="pm-table"&gt;</code>). Rendering shadow DOM on the server (declarative
  shadow DOM) is planned: see the{' '}<a href={`${REPO_URL}/blob/main/ROADMAP.md`}>roadmap</a>.
</p>
<p>Problems with hydration warnings or{' '}<code>window is not defined</code>? See{' '}<a href="/docs/troubleshooting#ssr">troubleshooting</a>.</p></>
  )
}
