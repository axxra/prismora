import { REPO_URL } from '@prismora/elements/version'
import { Code } from '#lib/components/Code.tsx'

export default function UpgradingPage() {
  return (
    <><h1>Upgrade guide</h1>
<p class="pm-lead">How to move to a new version, and the few things each version asks you to check.</p>
<p>For automated migrations, read <code>MANIFEST.moved</code> from <code>@prismora/elements/manifest</code>. Each former package maps its subpaths to current imports. The root uses <code>.</code> and patterns use <code>*</code>. Older manifests may omit this field.</p>
<h2 id="how">How to upgrade</h2>
<Code code={`npx @prismora/cli update    # every @prismora/* package to the latest version, then your theme CSS is rebuilt
npx @prismora/cli doctor    # one version everywhere, no duplicate copies, styles and elements wired in`} />
<p><code>update</code>{' '}uses your package manager and keeps all packages on one version. Then read the section for the
  version you moved to below, build, and look at your pages once in light and dark. The full list of changes is in
  the{' '}<a href="/docs/changelog">changelog</a>.
</p>
<h2 id="v0-14">0.13 to 0.14</h2>
<p>Keep your current component and stylesheet imports. The default labels stay in English. To change them, see <a href="/docs/localization">component languages</a>.</p>
<p>If you extend <code>PmElement</code> and draw your own <code>data-tone</code> or layout classes inside the shadow root, include the full <code>sharedStyles</code> sheet. The base styles now contain the shared reset and visually hidden utility.</p>
<Code code={`import { PmElement, sharedStyles } from '@prismora/elements/base'

class MyPanel extends PmElement {
  static override styles = [...PmElement.styles, sharedStyles]
}`} />
<h2 id="v0-13">0.12 to 0.13</h2>
<p>Existing imports keep working. If you load <code>foundation.css</code> and a complete generated theme, you can replace that single base import with <code>@prismora/elements/css/foundation-core.css</code> to omit the default theme. Keep your generated theme after the base. For partial overrides or a theme built without surfaces, keep the old import. See <a href="/docs/theming#stylesheets">Choose one base stylesheet</a>.</p>
<h2 id="v0-10">0.9 to 0.10</h2>
<p>No change is needed: everything you wrote keeps working. The named choices of corners, density and motion are
  deprecated, and will be removed in 1.0.</p>
<h3 id="v0-10-parameters">Corners, density and motion are numbers</h3>
<p>Replace a name with the number it stands for (the full list is under{' '}<a href="/docs/theming#deprecated-names">Deprecated names</a>):</p>
<Code code={`// prismora.theme.ts
radius: 'soft'          →  radius: 12                  // the base radius in pixels
radius: 'pill'          →  radius: { base: 8, control: 10 }
density: 'compact'      →  space: { density: 0.85 }
motion: 'reduced'       →  motion: { speed: 0.5 }

<!-- markup -->
data-radius="soft"      →  style="--pm-radius: 12px"
data-density="compact"  →  style="--pm-density: 0.85"
--pm-radius-factor: 1.5 →  --pm-radius: 12px`} />
<p><code>data-motion</code>{' '}on{' '}<code>&lt;html&gt;</code>{' '}stays: it is the visitor's own setting (none, reduced, full). In your own CSS, use the corner roles{' '}<code>--pm-radius-surface</code>,{' '}<code>--pm-radius-control</code>{' '}and{' '}<code>--pm-radius-chip</code>{' '}rather than a step such as{' '}<code>--pm-radius-lg</code>, so your pieces follow the theme's corners with Prismora's.</p>
<h2 id="v0-9">0.8 to 0.9</h2>
<p>Most projects need no change. Check the first point if you write pagination as plain HTML, the second if the
  options of a multiple choice can have a comma in their value, the third if your Content-Security-Policy allows
  the no-flash script by hash, the fourth if you use the React or Svelte{' '}<code>Table</code>{' '}or{' '}<code>DataTable</code>{' '}
  with TypeScript, and the list under them if you use native mode on phones.</p>
<h3 id="v0-9-pagination">Pagination written as plain HTML</h3>
<p>A page button is{' '}<code>.pm-page-btn</code>{' '}now. It was{' '}<code>.pm-page</code>, which is also the class of the page
  layout, so a page laid out with{' '}<code>.pm-page</code>{' '}was centred and cut to the height of a button. Rename the
  class on your links and buttons:</p>
<Code code={`<nav class="pm-pagination" aria-label="Pages">
  <a class="pm-page-btn" href="?page=1" aria-current="page">1</a>
  <a class="pm-page-btn" href="?page=2">2</a>
</nav>`} />
<p>The old name is deprecated and still drawn as a page button until the next major version, but only directly inside
  a{' '}<code>.pm-pagination</code>.{' '}<a href="/components/pagination"><code>&lt;pm-pagination&gt;</code></a>{' '}needs no
  change; style its buttons with{' '}<code>::part(page)</code>.</p>
<h3 id="v0-9-values">Chosen values that hold a comma</h3>
<p><code>&lt;pm-checkbox-group&gt;</code>,{' '}<code>&lt;pm-toggle-group multiple&gt;</code>,{' '}<code>&lt;pm-combobox multiple&gt;</code>
  {' '}and{' '}<code>&lt;pm-tree-select multiple&gt;</code>{' '}keep their selection as a list. Before, they kept it as{' '}
  <code>value</code>, joined with commas, so an option whose value holds a comma (<code>"Portland, OR"</code>) was
  chosen and sent as two. Nothing changes for values without a comma. Where yours can hold one:</p>
<ul><li>read{' '}<code>values</code>{' '}(or{' '}<code>detail.values</code>{' '}of{' '}<code>pm-change</code>), not{' '}
  <code>value.split(',')</code>;</li>
<li>set a selection with{' '}<code>values</code>, or write a JSON array in the attribute:</li></ul>
<Code code={`<pm-checkbox-group name="city" value='["Portland, OR", "Salem"]'>…</pm-checkbox-group>

group.values = ['Portland, OR', 'Salem'];
group.values;   // ['Portland, OR', 'Salem']
group.value;    // 'Portland, OR,Salem' (the short form, for values without a comma)`} />
<p><code>value="a,b"</code>{' '}still means two choices.</p>
<h3 id="v0-9-no-flash">A Content-Security-Policy that allows the no-flash script by hash</h3>
<p>The text of{' '}<code>noFlashScript</code>{' '}changed: it now keeps what the page was written with (<code>&lt;html mobile&gt;</code>,
  a style control set inline) where a saved choice goes over it, so that{' '}<code>ThemeController.reset()</code>{' '}can put
  it back. A policy that allows the script by its hash needs the new one:{' '}
  <a href="/docs/troubleshooting#csp">Troubleshooting</a>{' '}shows the hash of the version you
  read it for, or work it out from the string your build inlines. A policy with a nonce needs no change.</p>
<h3 id="v0-9-table-rows">Typed rows in the React and Svelte tables</h3>
<p><code>Table</code>{' '}and{' '}<code>DataTable</code>{' '}from{' '}<code>@prismora/elements/react</code>{' '}and{' '}<code>/svelte</code>{' '}
  now know the type of their rows, where they took any row before. Nothing changes when your code runs; the type
  check finds what it could not see:</p>
<ul><li>a callback or an event handler that reads a field the row type does not have (<code>row.totla</code>) is an
  error: that is the mistake this is for;</li>
<li>rows without a declared type (<code>unknown[]</code>, or no{' '}<code>rows</code>{' '}prop at all) are plain records, whose
  values are{' '}<code>unknown</code>: give the row type (<code>&lt;DataTable&lt;Order&gt; …&gt;</code>{' '}in React, typed{' '}
  <code>rows</code>{' '}in Svelte) or narrow the value before you use it;</li>
<li><code>DataTableProps</code>{' '}and{' '}<code>TableProps</code>{' '}take the row type:{' '}<code>DataTableProps&lt;Order&gt;</code>. Without
  it they describe a table of plain records;</li>
<li>columns written for one row type and rows of another no longer fit together.</li></ul>
<p>The Vue wrappers are unchanged; there{' '}<code>tableOf&lt;Order&gt;()</code>{' '}and{' '}<code>dataTableOf&lt;Order&gt;()</code>{' '}are new
  (<a href="/docs/frameworks#typed-table-rows">Typed table rows</a>).</p>
<h3 id="v0-9-sign-in">A sign-in page copied from the template</h3>
<p>The single sign-on step of the sign-in template ended in "You are signed in" for any address whose domain was in{' '}
  <code>ssoDomains</code>, with nothing checked. It was sample code, but a project that copied the template has it in its
  own{' '}<code>behavior.ts</code>, and upgrading the package does not change a copied file. Copy the template again
  (<code>prismora add sign-in --write --force</code>), or change the single sign-on branch yourself: ask your server
  where the visitor signs in (<code>startSso(email)</code>{' '}in the template's{' '}<code>data.ts</code>), send them
  there, and show the signed-in state only for what your server answers. An email address is never proof of who
  is typing it: the identity provider checks the visitor, and your server signs them in when the provider sends
  them back.</p>
<h3 id="v0-9-row-key">The row key of a typed data table</h3>
<p>With a row type,{' '}<code>rowKey</code>{' '}of{' '}<code>DataTable</code>{' '}(React, Svelte) and of{' '}
  <code>PmDataTable&lt;Order&gt;</code>{' '}is a field of that type, so a misspelt key (<code>rowKey="orderID"</code>{' '}for{' '}
  <code>orderId</code>) is a type error where it used to select rows by their position. Name a field the rows have.
  A key known only when the page runs (a string from a setting) takes the table of any row:{' '}
  <code>&lt;DataTable&lt;Order &amp; Row&gt; …&gt;</code>{' '}or{' '}<code>PmDataTable&lt;Row&gt;</code>. The element in HTML,
  Vue and Solid are unchanged.</p>
<h3 id="v0-9-notice">Changes you may notice</h3>
<ul><li>On a phone in native mode (<code>mobile</code>){' '}<code>&lt;pm-drawer&gt;</code>{' '}follows{' '}<code>mobile-variant</code>,
  as{' '}<code>&lt;pm-dialog&gt;</code>{' '}does: a start or end drawer opens as a bottom sheet (the default), over the whole
  screen (<code>fullscreen</code>) or as a dialog in the middle (<code>center</code>). A drawer that should stay at its
  side on phones sets{' '}<code>mobile="false"</code>.</li>
<li><code>size</code>{' '}on a start or end{' '}<code>&lt;pm-drawer&gt;</code>{' '}sets its width (<code>sm</code>{' '}20rem,{' '}
  <code>md</code>{' '}24rem,{' '}<code>lg</code>{' '}32rem,{' '}<code>full</code>). Before, it did nothing there.</li>
<li>On a phone in native mode a{' '}<code>.pm-action-bar</code>{' '}outside the app shell is fixed to the bottom edge of
  the screen, and the page ends above it.</li>
<li>A{' '}<code>tone</code>{' '}on a{' '}<code>&lt;pm-list-item&gt;</code>{' '}colours the row's text and leading icon. Before, it
  reached nothing in the row.</li>
<li><code>&lt;pm-scheduler&gt;</code>{' '}has a month view, so{' '}<code>view</code>{' '}in the detail of{' '}<code>pm-navigate</code>
  {' '}can be{' '}<code>"month"</code>{' '}(the type{' '}<code>SchedulerView</code>), and a narrow scheduler shows a switch
  between Day and Month.</li>
<li>A series of{' '}<code>&lt;pm-chart&gt;</code>{' '}with its own{' '}<code>prefix</code>{' '}or{' '}<code>suffix</code>{' '}no longer
  also takes the chart's{' '}<code>value-prefix</code>{' '}and{' '}<code>value-suffix</code>.</li>
<li><code>prismora add</code>{' '}of an application template also writes the app shell's behaviour and data into{' '}
  <code>prismora/app-shell/</code>{' '}(the workspace switcher and the command palette). Files that are already there
  are kept.</li>
<li><code>form.reset()</code>{' '}resets every Prismora control at once, in what the form sends and in its validity.
  A control with a text value goes back to its{' '}<code>value</code>{' '}attribute as it is at the reset, as a native
  field goes back to its{' '}<code>defaultValue</code>, so a framework that writes the attribute for a new record
  gets that record's default.</li>
<li>A control moved within its form keeps what was entered in it.</li>
<li><code>&lt;pm-number-input&gt;</code>{' '}steps as a native number field: from{' '}<code>min</code>, in exact decimals, a
  value off the steps first goes to the next one.</li>
<li><code>&lt;pm-date-picker&gt;</code>{' '}refuses a value set from code that a reader could not type: a date that does
  not exist, outside{' '}<code>min</code>/<code>max</code>, refused by{' '}<code>isDateDisabled</code>, or a range with
  its end before its start or missing. Such a form no longer submits until it is corrected.</li>
<li><code>&lt;pm-scheduler&gt;</code>{' '}draws events by the wall clock on the days the clocks change.</li>
<li><code>&lt;pm-data-table&gt;</code>{' '}drops a selection made by position (rows without their key field) when{' '}
  <code>rows</code>{' '}is replaced; with{' '}<code>manual</code>{' '}it exports the selected rows of every page it showed and
  fires{' '}<code>pm-export</code>{' '}before an export.</li></ul>
<h2 id="v0-8">0.7 to 0.8</h2>
<p>Most projects need no change: nothing changes if you load{' '}<code>prismora.css</code>{' '}or{' '}<code>core.css</code>. Check
  these two points if you import stylesheets one by one.</p>
<h3 id="v0-8-filter-bar"><code>.pm-filter-bar</code>{' '}with{' '}<code>foundation.css</code>{' '}alone</h3>
<p>The filter bar is an element now (<a href="/components/filter-bar"><code>&lt;pm-filter-bar&gt;</code></a>), and the{' '}
<code>.pm-filter-bar</code>{' '}and{' '}<code>.pm-filter-group</code>{' '}classes moved out of the page layout in{' '}
<code>foundation.css</code>{' '}into a stylesheet of their own. Only if you load{' '}<code>foundation.css</code>{' '}alone and
  write those classes by hand, add:</p>
<Code code={`import '@prismora/elements/css/foundation.css';
import '@prismora/elements/css/components/filter-bar.css';`} />
<h3 id="v0-8-scroll-area"><code>.pm-scroll-area</code>{' '}with{' '}<code>components/helpers.css</code></h3>
<p>The scroll area is an element too (<a href="/components/scroll-area"><code>&lt;pm-scroll-area&gt;</code></a>), and its
  class moved from{' '}<code>components/helpers.css</code>{' '}to{' '}<code>components/scroll-area.css</code>. A page that
  imports{' '}<code>helpers.css</code>{' '}for that class imports the new file instead:</p>
<Code code={`import '@prismora/elements/css/components/scroll-area.css';`} />
<h3 id="v0-8-notice">Changes you may notice</h3>
<ul><li>The large view of{' '}<code>&lt;pm-image zoomable&gt;</code>{' '}zooms and pans (it is a{' '}<code>&lt;pm-zoom&gt;</code>), so a click
  on the image no longer closes it: Close, Escape or a click around the image do.</li>
<li>The detail of{' '}<code>pm-send</code>{' '}from{' '}<code>&lt;pm-composer&gt;</code>{' '}also has{' '}<code>mentions</code>, the ids of the
  people the message names (an empty list without mentions).</li></ul>
<h2 id="v0-7">0.6 to 0.7</h2>
<p>Prismora is one package now:{' '}<code>@prismora/elements</code>{' '}has the elements, the CSS, the theme engine, tokens,
  colour, motion and the React, Vue, Svelte, Solid and Angular wrappers, as subpaths (<a href={`${REPO_URL}/blob/main/docs/rfcs/0001-one-package.md`}>why</a>).
  Your app keeps working without a change: each old package has one last release, 0.7.0, that re-exports its new path.
  Those get no updates, so move your imports when you can.</p>
<h3 id="v0-7-imports">Imports</h3>
<p>Replace each old import with its new one, then remove the old packages.{' '}<code>npx @prismora/cli doctor</code>{' '}lists
  the ones your{' '}<code>package.json</code>{' '}still has.</p>
<table class="pm-table"><thead><tr><th>Before</th><th>Now</th></tr></thead>
<tbody><tr><td><code>@prismora/css</code></td><td><code>@prismora/elements/css</code></td></tr>
<tr><td><code>@prismora/css/foundation.css</code></td><td><code>@prismora/elements/css/foundation.css</code></td></tr>
<tr><td><code>@prismora/css/core.css</code></td><td><code>@prismora/elements/css/core.css</code></td></tr>
<tr><td><code>@prismora/css/theme.css</code></td><td><code>@prismora/elements/css/theme.css</code></td></tr>
<tr><td><code>@prismora/css/typography.css</code></td><td><code>@prismora/elements/css/typography.css</code></td></tr>
<tr><td><code>@prismora/css/utilities.css</code></td><td><code>@prismora/elements/css/utilities.css</code></td></tr>
<tr><td><code>@prismora/css/components/&lt;name&gt;.css</code></td><td><code>@prismora/elements/css/components/&lt;name&gt;.css</code></td></tr>
<tr><td><code>@prismora/css/src/&lt;file&gt;.css</code></td><td><code>@prismora/elements/css/src/&lt;file&gt;.css</code></td></tr>
<tr><td><code>@prismora/theme</code></td><td><code>@prismora/elements/theme</code></td></tr>
<tr><td><code>@prismora/theme/browser</code></td><td><code>@prismora/elements/theme/browser</code></td></tr>
<tr><td><code>@prismora/tokens</code></td><td><code>@prismora/elements/tokens</code></td></tr>
<tr><td><code>@prismora/color</code></td><td><code>@prismora/elements/color</code></td></tr>
<tr><td><code>@prismora/motion</code></td><td><code>@prismora/elements/motion</code></td></tr>
<tr><td><code>@prismora/react</code></td><td><code>@prismora/elements/react</code></td></tr>
<tr><td><code>@prismora/vue</code></td><td><code>@prismora/elements/vue</code></td></tr>
<tr><td><code>@prismora/svelte</code></td><td><code>@prismora/elements/svelte</code></td></tr>
<tr><td><code>@prismora/solid</code></td><td><code>@prismora/elements/solid</code></td></tr>
<tr><td><code>@prismora/angular</code></td><td><code>@prismora/elements/angular</code></td></tr></tbody></table>
<Code code={`npm install @prismora/elements@latest
npm uninstall @prismora/css @prismora/theme @prismora/react   # the ones your app has`} />
<p>A page without a bundler loads the same files from the one package: the stylesheet is{' '}
<code>@prismora/elements/css/dist/prismora.css</code>{' '}and the theme runtime{' '}<code>@prismora/elements/dist/theme/browser.js</code>{' '}
  (see{' '}<a href="/docs/cdn">CDN &amp; script tags</a>).</p>
<h3 id="v0-7-peers">Your framework is a peer dependency</h3>
<p>The wrappers need your framework, so React, Vue, Svelte, Solid and Angular are optional peer dependencies of{' '}
<code>@prismora/elements</code>: nothing extra is installed, and your package manager checks the version you have
  against the range the wrappers support (<a href="/docs/frameworks">frameworks</a>). An app on an older major that
  uses only the elements (Angular 19, for example) can install with{' '}<code>--legacy-peer-deps</code>.</p>
<h2 id="v0-5">0.4 to 0.5</h2>
<p>Most projects need no change. Two points.</p>
<h3 id="v0-5-text-size">Your own text size on{' '}<code>html</code></h3>
<p>The text size setting (<code>data-text-size</code>) now sets{' '}<code>--pm-text-scale</code>{' '}instead of the root{' '}
<code>font-size</code>. CSS of your own that set{' '}<code>font-size</code>{' '}on{' '}<code>html</code>{' '}to change the text size should set the scale:</p>
<Code code={`/* before */
html.large-text { font-size: 112.5%; }
/* now */
html.large-text { --pm-text-scale: 1.125; }`} lang="css" />
<h3 id="v0-5-large-screens">Pages on large screens</h3>
<p>The page column is wider (<code>--pm-width-page</code>{' '}is 80rem, was 72rem), and from 1280px to 1920px wide
  everything in{' '}<code>rem</code>{' '}grows evenly, up to 1.125 times. Look at your pages once on a large screen. To keep
  the old sizes, set{' '}<code>--pm-width-page: 72rem</code>{' '}on{' '}<code>:root</code>{' '}and{' '}<code>typography: {'{'} growth: 1 {'}'}</code>{' '}in the theme
  (see{' '}<a href="/docs/tokens#layout">Layout and screen size</a>).</p>
<h2 id="v0-4">0.3 to 0.4</h2>
<p>Only for apps that import brand marks.</p>
<h3 id="v0-4-brands">Nine brand marks are gone</h3>
<p><code>@prismora/icons/brands</code>{' '}now has only marks released under CC0. These nine had other licences and were
  removed:{' '}<code>git</code>,{' '}<code>yarn</code>,{' '}<code>deno</code>,{' '}<code>javascript</code>,{' '}<code>rust</code>,{' '}
<code>vue</code>,{' '}<code>angular</code>,{' '}<code>storybook</code>{' '}and{' '}<code>android</code>. An import of one fails to
  build: use a stroke icon instead (<code>code</code>,{' '}<code>package</code>,{' '}<code>smartphone</code>,{' '}<code>layers</code>), or
  the brand's own artwork under its owner's terms.</p>
<h2 id="v0-3">0.2 to 0.3</h2>
<p>Nothing to change.</p>
<h2 id="v0-2">0.1 to 0.2</h2>
<p>Most projects need no change. Check these six points.</p>
<h3 id="v0-2-init">Scripts that run{' '}<code>prismora init</code></h3>
<p>Without a terminal,{' '}<code>init</code>{' '}now needs{' '}<code>--yes</code>{' '}to write files. With{' '}<code>--json</code>{' '}alone it prints the plan and exits with code 1.</p>
<Code code={`# before
npx @prismora/cli init --json --framework vue
# now
npx @prismora/cli init --yes --json --framework vue`} />
<h3 id="v0-2-shell">App shell styles with{' '}<code>foundation.css</code>{' '}alone</h3>
<p>
The app shell styles moved out of{' '}<code>foundation.css</code>. Nothing changes if you load{' '}<code>prismora.css</code>{' '}
or{' '}<code>core.css</code>, or if you use the new{' '}<code>&lt;pm-app&gt;</code>{' '}element (it brings its styles). Only if you
  load{' '}<code>foundation.css</code>{' '}alone and write the{' '}<code>.pm-app</code>{' '}classes by hand, add:
</p>
<Code code={`import '@prismora/elements/css/foundation.css';
import '@prismora/elements/css/components/app.css';
import '@prismora/elements/css/components/app-bar.css';`} />
<h3 id="v0-2-split">Widths of{' '}<code>.pm-split</code>{' '}and{' '}<code>.pm-switcher</code></h3>
<p><code>--pm-side</code>,{' '}<code>--pm-split-min</code>{' '}and{' '}<code>--pm-switch-at</code>{' '}were ignored in 0.1: the side
  column was always 18rem and the switcher always folded at 40rem. They work now, so a page that sets them gets the
  size it asked for. Look at those pages once.
</p>
<h3 id="v0-2-angular">Angular 17 to 19</h3>
<p><code>@prismora/elements/angular</code>{' '}is compiled with Angular 20 and needs Angular 20 or newer (an Angular app cannot
  link a library compiled with a newer Angular). On Angular 17 to 19, use the elements directly: they work in every
  Angular version, the wrapper only adds forms integration.
</p>
<Code code={`import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import '@prismora/elements/button';

@Component({ selector: 'app-root', schemas: [CUSTOM_ELEMENTS_SCHEMA], template: '<pm-button>Save</pm-button>' })
export class App {}`} />
<h3 id="v0-2-angular-size">Angular:{' '}<code>ng build</code>{' '}stops at the 1&nbsp;MB limit</h3>
<p>
There are more elements in 0.2, and all of them in the first bundle is more than a new Angular project allows. If{' '}
<code>src/main.ts</code>{' '}has{' '}<code>import '@prismora/elements/define';</code>, replace it with this line at the end
  of the file (what{' '}<code>prismora init</code>{' '}now writes), or with one import per element you use.
</p>
<Code code={`void import('@prismora/elements/define');`} lang="js" />
<h3 id="v0-2-icons">Icons look slightly different</h3>
<p>
Every icon is now the Lucide drawing of the same name. All names from 0.1 still exist, so nothing breaks, but
  compare a screen with many icons. There are over 1,100 icons now, in 23 categories, plus brand marks in{' '}
<code>@prismora/icons/brands</code>.
</p>
<h3 id="v0-2-define"><code>define()</code>{' '}is deprecated</h3>
<p>It has done nothing since elements began registering when imported. It still works and warns once.</p>
<Code code={`// before
import { define } from '@prismora/elements';
define();
// now
import '@prismora/elements/define';   // or import only the elements you use`} />
<h3 id="v0-2-fixes">Fixes you may notice</h3>
<ul><li>Read-only{' '}<code>pm-checkbox</code>{' '}and{' '}<code>pm-switch</code>{' '}no longer toggle.</li>
<li><code>[hidden]</code>{' '}always hides, also on an element with a layout class such as{' '}<code>pm-cluster</code>.</li>
<li><code>pm-tabs orientation="vertical"</code>{' '}becomes a row of tabs on screens narrower than 40rem.</li>
<li>A required{' '}<code>pm-radio-group</code>{' '}shows the same mark after its label as other required fields.</li>
<li>Running{' '}<code>prismora init</code>{' '}again keeps your theme instead of resetting it to the default.</li></ul>
<h2 id="help">If something broke</h2>
<p>
Run{' '}<code>npx @prismora/cli doctor</code>{' '}first: it finds mixed versions and duplicate copies, the usual causes.
  Then see{' '}<a href="/docs/troubleshooting">troubleshooting</a>, or open an{' '}
<a href={`${REPO_URL}/issues/new/choose`}>issue</a>{' '}with the smallest markup that shows it.
</p></>
  )
}
