import { Code } from '#lib/components/Code.tsx'

export default function UpgradingPage() {
  return (
    <><h1>Upgrade guide</h1>
<p class="pm-lead">How to move to a new version, and the few things each version asks you to check.</p>
<h2 id="how">How to upgrade</h2>
<Code code={`npx @prismora/cli update    # every @prismora/* package to the latest version, then your theme CSS is rebuilt
npx @prismora/cli doctor    # one version everywhere, no duplicate copies, styles and elements wired in`} />
<p><code>update</code>{' '}uses your package manager and keeps all packages on one version. Then read the section for the
  version you moved to below, build, and look at your pages once in light and dark. The full list of changes is in
  the{' '}<a href="/docs/changelog">changelog</a>.
</p>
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
  Angular version, the package only adds forms integration.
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
<a href="https://github.com/axxra/prismora/issues/new/choose">issue</a>{' '}with the smallest markup that shows it.
</p></>
  )
}
