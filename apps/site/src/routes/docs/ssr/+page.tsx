import { SSR } from '@prismora/elements/ssr'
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
<li><strong>Elements hold their place.</strong>{' '}An element with a height of its own takes it from its attributes until its script runs: a field from <code>size</code>, <code>label</code> and <code>hint</code>, a chart from <code>height</code>, a split view from <code>position</code> and <code>orientation</code>. A browser that cannot read a number from an attribute in CSS holds the default size. What only the script can count, such as the rows a table is given, is held at a usual height: set <code>min-block-size</code> where you know a better one.</li>
<li><strong>Overlays stay out of the page.</strong>{' '}The content of a dialog, drawer, menu, popover, tooltip or command palette is hidden by the stylesheet until its element is defined, so it never flashes in the page.</li>
<li><strong>A code block draws when it comes near the screen.</strong>{' '}Until then its text stands in the page, in a box of the same size, so a page with many examples starts as fast as a page with one. This works for code in the element, as text or as a highlighted <code>&lt;pre&gt;</code>. A block that gets its code from the <code>code</code> property has nothing to show before, and draws at once. While a block waits its tag stays as your server wrote it. A stylesheet of your own for <code>pm-code-block:not(:defined)</code> covers the waiting block too when it says <code>pm-code-block:is(:not(:defined), :state(undrawn))</code>.</li>
<li><strong>Keep essential content available.</strong> Use a native link or submit button for actions that must work before scripts arrive.</li></ul>
<h2 id="fallback">A chart before registration</h2>
<p>Render a short description from the same data as the chart. If the script is late or fails to download, the text remains visible. On upgrade, <code>pm-chart</code> draws the chart and its accessible data table in a shadow root. It has no default slot, so the fallback text stops displaying.</p>
<Code code={`<pm-chart type="bar" label="Orders"
  labels="Mon,Tue" values="8,13" height="240">
  <p>Orders rose from 8 on Monday to 13 on Tuesday.</p>
</pm-chart>`} />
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
<tbody><tr><td>Next.js, React Router, TanStack Start</td><td><code>@prismora/elements/react</code>{' '}components are client components (<code>'use client'</code>{' '}is in the package). In a server component, write the tag (<code>&lt;pm-card&gt;</code>) or import the wrapper in a client component. React’s development build may list attributes that an element wrote before React took over the page, such as <code>role</code> or <code>tabindex</code>. React leaves them as they are and draws nothing again. The production build does not look for them.</td></tr>
<tr><td>Nuxt, Vue</td><td>Tell the compiler that{' '}<code>pm-</code>{' '}tags are custom elements (<code>isCustomElement</code>);{' '}<code>init</code>{' '}sets it.</td></tr>
<tr><td>SvelteKit</td><td>Import the wrappers or register individual elements from the layout that uses them.</td></tr>
<tr><td>SolidStart</td><td>Import the elements in{' '}<code>entry-client.tsx</code>.</td></tr>
<tr><td>Astro</td><td>Import elements in a{' '}<code>&lt;script&gt;</code>{' '}of the layout; the no-flash script needs{' '}<code>is:inline</code>.</td></tr>
<tr><td>Angular</td><td>Add{' '}<code>CUSTOM_ELEMENTS_SCHEMA</code>{' '}to components that use{' '}<code>pm-</code>{' '}tags.</td></tr></tbody></table>
<h2 id="declarative-shadow-dom">Optional declarative shadow DOM</h2>
<p>For a Lit template, select the controls whose styled interiors should arrive in the original response. The browser parses each shadow root before JavaScript arrives. Hydration connects listeners to those same controls. Each instance adds HTML and inline shadow styles, so check the response size. A site with a Content-Security-Policy gives the styles <a href="#style-policy">a nonce</a>.</p>
<p>Install the optional <a href="https://lit.dev/docs/ssr/server-usage/">Lit Labs server renderer</a> and <a href="https://lit.dev/docs/ssr/client-usage/">hydration support</a> in the app using them. The default Prismora installation has no dependency on those experimental packages.</p>
<Code code={`bun add lit@3 @lit-labs/ssr@4 @lit-labs/ssr-client@1`} />
<h3 id="shared-template">1. Share a template</h3>
<Code file="status.ts" code={`import { html } from 'lit';

export const status = (value: number) => html\`
  <pm-card heading="Upload">
    <pm-progress label="Progress" value=\${value} show-value></pm-progress>
    <pm-button slot="footer" href="/files">Files</pm-button>
  </pm-card>
\`;`} />
<h3 id="select-controls">2. Choose the server-rendered controls</h3>
<Code file="server.ts" code={`import { LitElementRenderer, render } from '@lit-labs/ssr';
import { collectResult } from '@lit-labs/ssr/lib/render-result.js';
import { shadowRenderer } from '@prismora/elements/ssr';
import '@prismora/elements/button';
import '@prismora/elements/card';
import '@prismora/elements/progress';
import { status } from './status';

const renderer = shadowRenderer(LitElementRenderer, [
  'pm-card', 'pm-progress', 'pm-button',
]);
const body = await collectResult(render(status(40), {
  elementRenderers: [renderer],
}));`} />
<p>Send the resulting HTML as the contents of a dedicated container such as <code>&lt;main id="upload"&gt;</code>. The renderer selects only the listed tags, even when another route registers more elements. Use the static attribute <code>data-pm-client</code> on an individual instance to leave its interior for the browser. The renderer marks declarative hosts with <code>data-pm-ssr</code> to skip placeholder sizing rules.</p>
<p>Use trusted templates and escaped bindings for text. Validate link destinations and keep secrets out of the HTML. Preserve Lit’s comments, attributes and shadow templates through minification and caching. Assigning the fragment to <code>innerHTML</code> does not attach declarative roots.</p>
<h3 id="hydrate-after-parsing">3. Hydrate after parsing</h3>
<Code file="client.ts" code={`import '@prismora/elements/hydrate';
import { hydrate } from '@lit-labs/ssr-client';
import { status } from './status';

const root = document.getElementById('upload');
if (root) {
  hydrate(status(40), root);
  await Promise.all([
    import('@prismora/elements/button'),
    import('@prismora/elements/card'),
    import('@prismora/elements/progress'),
  ]);
}`} />
<p>Import <code>@prismora/elements/hydrate</code> first, before any module imports Lit or registers an element. It loads Lit’s hydration support. It also teaches the elements to take over the server’s markup, to keep what a visitor typed, ticked or opened before the script arrived, and to tell your application about it once. Without this import an element drops the markup and draws its own. Pages that hydrate nothing do not need it. A script that runs before the page has been read, because it is <code>async</code> or comes ahead of the elements, is fine: each element waits for its markup. Hydrating the outer template supplies property bindings and releases nested elements waiting for their parent. For a single standalone element with plain attributes and no client updates to its container, the <a href={`${REPO_URL}/blob/main/tests/ssr/client.mts`}>short client entry</a> suffices.</p>
<p>Deduplicate Lit in the browser bundle. Use matching builds and the same initial data, icons, locale and labels on both sides. Pass theme defaults that affect markup explicitly. The server cannot measure the viewport or know which children will arrive later in a stream. It does not see that loose text with a link or a bold word in a card is one sentence either, so put such a sentence in a <code>&lt;p&gt;</code>. Optional slot spacing, scroll controls and media can adjust after hydration. Use <code>data-pm-client</code> for tables with light DOM cell templates or when browser-only data changes the initial template.</p>
<h3 id="style-policy">With a Content-Security-Policy</h3>
<p>Lit writes the styles of each shadow root into the markup as a <code>&lt;style&gt;</code>. A policy such as <a href="/docs/troubleshooting#csp">the one for the no-flash script</a> with <code>style-src 'self'</code> refuses those. Give the renderer the nonce of the response, and the controls are styled before any script:</p>
<Code file="server.ts" code={`const nonce = crypto.randomUUID().replaceAll('-', '');   // a new one for each response
const renderer = shadowRenderer(LitElementRenderer, ['pm-card', 'pm-progress', 'pm-button'], { nonce });

// Content-Security-Policy: style-src 'self' 'nonce-…'; style-src-attr 'unsafe-inline'`} />
<p>A page that cannot have a nonce, such as a static file, shows the controls without their styles until the script runs. <code>@prismora/elements/hydrate</code> then gives each element its styles, which the policy allows.</p>
<h2 id="fyrqo">Fyrqo static rendering and hydration</h2>
<p>Use this optional setup for document navigation when the first response needs a styled shadow control. The example generates one trusted fragment before the static build and serves one browser entry. Keep Prismora’s foundation and theme CSS in the layout. Let this entry own the control and avoid a second import through an island or the <code>elements</code> registry.</p>
<Code file="render.ts" code={`import { LitElementRenderer, render } from '@lit-labs/ssr'
import { collectResult } from '@lit-labs/ssr/lib/render-result.js'
import { html } from 'lit'
import { shadowRenderer } from '@prismora/elements/ssr'
import '@prismora/elements/progress'

const view = html\`<pm-progress label="Upload" value=\${40}></pm-progress>\`
const fragment = await collectResult(render(view, {
  elementRenderers: [shadowRenderer(LitElementRenderer, ['pm-progress'])],
}))
await Bun.write('src/fragment.ts', 'export const fragment = ' + JSON.stringify(fragment))`} />
<Code file="src/routes/+page.tsx" code={`import { fragment } from '../fragment'

export default function Page() {
  return <main innerHTML={fragment} />
}`} />
<p>Fyrqo writes the fragment directly into the response on the server. The document parser attaches its shadow root. Never assign untrusted text to <code>innerHTML</code> or insert the fragment in a browser effect. For request-time rendering, generate the same escaped fragment in a server loader and keep it out of island props.</p>
<Code file="client.ts" code={`import '@prismora/elements/hydrate'
import '@prismora/elements/progress'`} />
<Code file="fyrqo.config.ts" code={`import { staticAdapter } from 'fyrqo/adapters/static'
import { defineConfig } from 'fyrqo/config'

export default defineConfig({
  adapter: staticAdapter(),
  app: { head: '<script type="module" src="/hydrate.js"><\/script>' },
})`} />
<Code code={`bun render.ts
bun build client.ts --target=browser --outfile=public/hydrate.js
bunx fyrqo build
bunx fyrqo preview`} />
<p>Append the module to any existing head content. Module scripts defer until parsing finishes. The <a href={`${REPO_URL}/blob/main/tests/ssr/fyrqo.mts`}>static fixture</a> builds a real page. Its <a href={`${REPO_URL}/blob/main/tests/ssr/verify.mts`}>browser check</a> holds the script request until the original controls are visible. It then releases the script and checks node identity, layout, events and value updates. To repeat manually, block the module, reload and check the progress value before testing normal navigation with the module enabled.</p>
<h2 id="limits">Which controls can render on the server?</h2>
<p>The lists below come from <code>@prismora/elements/ssr</code>. Use <code>ShadowTag</code> to type your selection. The <a href={`${REPO_URL}/tree/main/tests/ssr`}>browser tests</a> compare the original elements with the hydrated ones and check representative controls before and after interaction.</p>
<h3 id="shadow-controls">Declarative shadow DOM ({SSR.shadow.length})</h3>
<p>Choose any of these tags from <code>SSR.shadow</code>. The default remains a browser upgrade.</p>
<p>{SSR.shadow.join(', ')}</p>
<h3 id="light-dom">Light DOM ({SSR.light.length})</h3>
<p>Render these tags and their children directly. They use no declarative shadow root. Their behavior still needs browser registration.</p>
<p>{SSR.light.join(', ')}</p>
<h3 id="browser-interiors">Browser-rendered interiors ({SSR.client.length})</h3>
<p>These elements depend on client state, live children, layout, clocks or browser APIs. Send a useful fallback such as a summary for a chart or ordinary HTML for a table that must be readable without scripts. Keep actions that must work immediately in native links or form controls.</p>
<p>{SSR.client.join(', ')}</p>
<p>Problems with hydration warnings or <code>window is not defined</code>? See <a href="/docs/troubleshooting#ssr">troubleshooting</a>.</p></>
  )
}
