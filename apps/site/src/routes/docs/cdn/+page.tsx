import { REPO_URL } from '@prismora/elements/version'
import { VERSION } from '@prismora/elements/version'
import { Code } from '#lib/components/Code.tsx'

export default function CdnPage() {
  const cdn = 'https://cdn.jsdelivr.net/npm';
    const page = `<!doctype html>
  <html lang="en">
    <head>
      <meta charset="utf-8" />
      <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      <title>My page</title>
      <link rel="stylesheet" href="${cdn}/@prismora/elements@${VERSION}/css/dist/prismora.css" />
      <script type="module" src="${cdn}/@prismora/elements@${VERSION}/dist/prismora.standalone.js"><\/script>
    </head>
    <body>
      <main class="pm-container pm-stack">
        <pm-card heading="Welcome">
          <pm-input label="Email" type="email" required></pm-input>
          <pm-button slot="footer" id="save">Continue</pm-button>
        </pm-card>
      </main>
      <script type="module">
        await customElements.whenDefined('pm-button');
        document.getElementById('save').addEventListener('click', () => Prismora.toast({ title: 'Saved', tone: 'success' }));
      <\/script>
    </body>
  </html>`;
    const icons = `<script type="module">
    import { bell, check, star } from '${cdn}/@prismora/icons@${VERSION}/dist/index.js';
    await customElements.whenDefined('pm-icon');
    Prismora.registerIcons([bell, check, star]);
  <\/script>

  <pm-button icon-start="check">Done</pm-button>`;
    const theme = `<link rel="stylesheet" href="./prismora.theme.css" />   <!-- after prismora.css -->

  <script type="module">
    import { ThemeController } from '${cdn}/@prismora/elements@${VERSION}/dist/theme/browser.js';
    const theme = new ThemeController();          // remembers the choice in localStorage
    document.getElementById('dark').addEventListener('click', () => theme.set({ mode: theme.resolvedMode === 'dark' ? 'light' : 'dark' }));
  <\/script>`;
    const sri = `curl -sL ${cdn}/@prismora/elements@${VERSION}/dist/prismora.standalone.js | openssl dgst -sha384 -binary | openssl base64 -A`;
    const sriTag = `<script type="module" crossorigin="anonymous"
    src="${cdn}/@prismora/elements@${VERSION}/dist/prismora.standalone.js"
    integrity="sha384-…the value the command printed…"><\/script>`;
  return (
    <><h1>CDN and script tags</h1>
<p class="pm-lead">No build step: one stylesheet and one script give a page every component.</p>
<h2 id="start">A complete page</h2>
<Code lang="markup" file="index.html" code={page} />
<p><code>prismora.css</code>{' '}has the tokens, the default theme and every component's styles.{' '}
<code>prismora.standalone.js</code>{' '}registers every element and puts the helpers on{' '}<code>window.Prismora</code>:{' '}
<code>toast</code>,{' '}<code>confirm</code>,{' '}<code>alert</code>,{' '}<code>registerIcons</code>,{' '}<code>setMobile</code>{' '}
and{' '}<code>VERSION</code>. The same files are on unpkg: replace{' '}<code>cdn.jsdelivr.net/npm</code>{' '}with{' '}<code>unpkg.com</code>.
</p>
<h2 id="pin">Always pin the version</h2>
<p>
The addresses above name an exact version ({VERSION}). Without one, a CDN serves whatever is newest, and a page can
  change under you. Use the same version for every{' '}<code>@prismora/*</code>{' '}file on the page.
</p>
<h2 id="icons">Icons</h2>
<p>Import the icons you use by name, straight from the CDN, and register them once:</p>
<Code lang="markup" code={icons} />
<p>Browse the names on the{' '}<a href="/docs/icons#browse">icons page</a>. Your own SVG works too:{' '}<code>{'{ name, body }'}</code>{' '}on a 24 by 24 grid.</p>
<h2 id="theme">Your theme and dark mode</h2>
<p>
Design a theme in the{' '}<a href="/generator">generator</a>, export it as CSS and load it after{' '}<code>prismora.css</code>{' '}
(or build it once with{' '}<code>npx @prismora/cli theme import "&lt;link&gt;" -o prismora.theme.css</code>). The ≈4.5 KB
  browser runtime switches light and dark and remembers the choice:
</p>
<Code lang="markup" code={theme} />
<p>
To avoid a flash of the wrong mode on load, put the no-flash script in{' '}<code>&lt;head&gt;</code>:{' '}
<code>npx @prismora/cli init --framework html</code>{' '}writes a page with it, or copy it from the{' '}
<a href={`${REPO_URL}/blob/main/examples/html/index.html`}>plain HTML example</a>.
</p>
<h2 id="sri">Subresource integrity</h2>
<p>
With an{' '}<code>integrity</code>{' '}attribute the browser refuses a file that is not byte for byte the one you checked.
  Work out the value for the exact version you load:
</p>
<Code lang="shell" code={sri} />
<Code lang="markup" code={sriTag} />
<p>jsDelivr also shows the value for every file under "Copy HTML + SRI" on the package page. Do the same for the stylesheet.</p>
<h2 id="csp">Content Security Policy</h2>
<p>A policy for a page that loads Prismora from jsDelivr:</p>
<Code lang="text" code={`default-src 'self';
script-src 'self' https://cdn.jsdelivr.net;
style-src 'self' https://cdn.jsdelivr.net;
style-src-attr 'unsafe-inline';
img-src 'self' data: blob:;
frame-src https://www.youtube-nocookie.com https://player.vimeo.com;`} />
<p>
Elements load their styles as constructable stylesheets, which a policy does not block. Some components set{' '}
<code>style</code>{' '}attributes for sizes and positions, hence{' '}<code>style-src-attr</code>{' '}(a style attribute cannot
  run code).{' '}<code>blob:</code>{' '}is for the pictures that a person chooses in{' '}<code>&lt;pm-file-upload&gt;</code>: without it the list shows no
  previews, and the crop step cannot open a picture.{' '}<code>frame-src</code>{' '}is for the videos in{' '}<code>&lt;pm-block-editor&gt;</code>; a page without
  that editor needs no such line. With this policy, scripts written inside the page (like the one in the example above) must move to a
  file, or be allowed by hash or nonce. More in{' '}<a href="/docs/troubleshooting#csp">troubleshooting</a>.
</p>
<h2 id="when">When to use a bundler instead</h2>
<table class="pm-table"><thead><tr><th></th><th>Script tag</th><th>Bundler (<code>npm install</code>)</th></tr></thead>
<tbody><tr><td>Loads</td><td>Every element, in one file</td><td>Only the elements you import</td></tr>
<tr><td>Good for</td><td>Prototypes, server-rendered pages, CMS themes, documentation</td><td>Applications</td></tr>
<tr><td>Types and wrappers</td><td>None</td><td>TypeScript types; React, Vue, Svelte, Solid and Angular components</td></tr></tbody></table>
<p>Moving later is one command:{' '}<code>npx @prismora/cli init</code>{' '}in a project with a bundler. The markup stays the same.</p></>
  )
}
