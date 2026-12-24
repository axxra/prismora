import { REPO_URL } from '@prismora/elements/version'
import { each } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import { VERSION } from '@prismora/elements/version'
import { versionList } from '#lib/versions.ts'

export default function VersioningPage() {
  const versions = versionList(VERSION).versions;
    // The examples name this release, so they never fall behind it.
    const [major, minor] = VERSION.split('.').map(Number) as [number, number];
  return (
    <><h1>Versioning and stability</h1>
<p class="pm-lead">One version for every package, and a clear promise about what may change between versions.</p>
<h2 id="one-version">One version</h2>
<p>
The{' '}<code>@prismora/*</code>{' '}packages (<code>elements</code>,{' '}<code>icons</code>,{' '}<code>fonts</code>,{' '}<code>cli</code>{' '}and{' '}
<code>mcp</code>) are built, tested and released together under one version number.
  Keep them on the same version in your project:{' '}<code>prismora doctor</code>{' '}reports a mismatch, and{' '}
<code>prismora update</code>{' '}moves all of them at once.
</p>
<Code code={`npx @prismora/cli doctor    # checks that every @prismora/* package has the same version
npx @prismora/cli update    # updates all of them and rebuilds your theme CSS`} />
<h2 id="before-1">Before 1.0 (now)</h2>
<table class="pm-table"><thead><tr><th>Release</th><th>May contain</th><th>What you do</th></tr></thead>
<tbody><tr><td>Patch ({major}.{minor}.<strong>1</strong>)</td><td>Fixes only. No change to anything public.</td><td>Update without reading.</td></tr>
<tr><td>Minor ({major}.<strong>{minor + 1}</strong>.0)</td><td>New features. Breaking changes are allowed, each with a{' '}<strong>Migration</strong>{' '}note in the{' '}<a href="/docs/changelog">changelog</a>.</td><td>Read the{' '}<a href="/docs/upgrading">upgrade guide</a>{' '}for that version.</td></tr></tbody></table>
<p>To stay on fixes only, pin the minor version:{' '}<code>"@prismora/elements": "~{major}.{minor}.0"</code>.</p>
<h2 id="public">What counts as public</h2>
<p>These are the things a breaking change is about. Everything else may change in any release.</p>
<ul><li><strong>Elements</strong>: tag names, attributes and properties, events and their{' '}<code>detail</code>, slots, CSS parts and public methods, as listed on each component page and in{' '}<code>components.json</code>.</li>
<li><strong>CSS</strong>: the{' '}<code>--pm-*</code>{' '}tokens, the{' '}<code>pm-*</code>{' '}classes and{' '}<code>data-*</code>{' '}attributes described in the docs, and the names of the published CSS files.</li>
<li><strong>Packages</strong>: every export path and exported name.</li>
<li><strong>CLI and files</strong>: commands, flags,{' '}<code>--json</code>{' '}output and{' '}<code>prismora.json</code>.</li></ul>
<p>
Not public: the shadow DOM inside an element (style it through tokens and parts), class names that start with an
  underscore or are not documented, private custom properties (<code>--_name</code>), the exact pixels of a
  component, and generated file contents.
</p>
<p>
The public surface is recorded in the repository as snapshots (exports of each package, the element manifest, the
  full token list). A pull request that changes it shows the change in review, so nothing public changes by accident.
</p>
<h2 id="deprecation">Deprecation</h2>
<p>
Where it is possible, something that will be removed is first deprecated: it keeps working, the console says once
  what to use instead, and the changelog names it.
</p>
<Code lang="text" code={`Prismora: define() is deprecated since 0.2.0. Use import '@prismora/elements/define' instead.`} />
<p>Before 1.0, a deprecated API is kept for at least one minor release. From 1.0, it is kept until the next major version.</p>
<h2 id="one-point-zero">What 1.0 means</h2>
<p>1.0 is a promise about stability, not a feature list. It is released when all of these hold:</p>
<ul><li>The public surface had no breaking change for one full minor release.</li>
<li>Everything removed on the way was deprecated first.</li>
<li>Continuous integration, including the browser, accessibility and size-budget suites, was green on every push for that whole cycle.</li></ul>
<p>From 1.0, Prismora follows{' '}<a href="https://semver.org">semantic versioning</a>: breaking changes only in major versions.</p>
<h2 id="runtime">The version at run time</h2>
<Code code={`import { VERSION } from '@prismora/elements/version';
console.log(VERSION); // "${VERSION}"`} />
<p>
Two different versions of{' '}<code>@prismora/elements</code>{' '}on one page share one icon registry, id counter and
  toast stack, and the console warns about the second copy, so a page keeps working while you remove the duplicate.
</p>
<h2 id="docs">Documentation of each version</h2>
<p>
This site documents{' '}<strong>v{VERSION}</strong>. An earlier release line that people still use gets its own copy
  of the whole site (documentation, components, templates and the theme generator) as it was at the last release of
  that line, so what you read matches what you have installed; the version menu in the header switches between them.
</p>
<table class="pm-table"><thead><tr><th>Release line</th><th>Documents</th><th>Install</th><th>Site</th></tr></thead>
<tbody>{each(versions, (v, i) => (<><tr><td>{v.line}{i === 0 ? ' (this site)' : ''}</td>
<td>v{v.version}</td>
<td><code>@prismora/elements@{i === 0 ? v.version : `~${v.version}`}</code></td>
<td>{(i === 0) ? (<><a href="/">Here</a></>) : (<><a href={v.url}>{v.url.replace('https://', '')}</a></>)}</td></tr></>))}</tbody></table>
<ul><li>A copy is kept for an earlier version that people still use; until then, the docs are those of the latest version.</li>
<li>A copy is frozen: it gets corrections to its text, not new features. It says at the top of every page that a newer version exists and links to the same page there.</li>
<li>Copies of earlier versions are kept out of search engines, so a search leads to the latest version.</li>
<li>What changed between versions is in the{' '}<a href="/docs/changelog">changelog</a>; what you have to do is in the{' '}<a href="/docs/upgrading">upgrade guide</a>.</li></ul>
<h2 id="plans">What is planned</h2>
<p>The{' '}<a href={`${REPO_URL}/blob/main/ROADMAP.md`}>roadmap</a>{' '}lists what each coming release is for.</p></>
  )
}
