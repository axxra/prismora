import { Code } from '#lib/components/Code.tsx'

export default function ContributingPage() {
  return (
    <><h1>Contributing</h1>
<p class="pm-lead">Prismora is open source under the MIT licence. Bug reports, ideas and pull requests are welcome.</p>
<h2 id="where">Where things go</h2>
<table class="pm-table"><thead><tr><th>You have</th><th>Go to</th></tr></thead>
<tbody><tr><td>A bug</td><td><a href="https://github.com/axxra/prismora/issues/new/choose">Issues</a>, with the smallest markup that shows it, the framework and the browser</td></tr>
<tr><td>A question</td><td><a href="https://github.com/axxra/prismora/discussions/categories/q-a">Discussions, Q&amp;A</a></td></tr>
<tr><td>An idea for an element, template or icon</td><td><a href="https://github.com/axxra/prismora/discussions/categories/ideas">Discussions, Ideas</a>. An accepted idea becomes an issue and a line in the roadmap</td></tr>
<tr><td>Something you built</td><td><a href="https://github.com/axxra/prismora/discussions/categories/show-and-tell">Discussions, Show and tell</a></td></tr>
<tr><td>A security problem</td><td>The private{' '}<a href="https://github.com/axxra/prismora/security/advisories/new">advisory form</a>, never a public issue</td></tr></tbody></table>
<h2 id="setup">Set up the repository</h2>
<p>You need{' '}<a href="https://bun.sh">Bun</a>{' '}and Chrome (for the browser tests).</p>
<Code code={`git clone https://github.com/axxra/prismora.git && cd prismora
bun install
bun run build
bun run dev            # this site and the generator at http://localhost:5173`} />
<h2 id="change">Make a change</h2>
<Code code={`bun run build          # regenerates CSS modules, wrappers and components.json
bun run typecheck
bun run lint
bun run test           # unit tests
bun test tests/components.test.ts    # the browser suite nearest to your change`} />
<p>Continuous integration runs every suite on each pull request, so locally the one or two suites near your change are enough.</p>
<h2 id="ready">A pull request is ready when</h2>
<ul><li>a test fails without the change and passes with it;</li>
<li>generated files are committed;</li>
<li>the changelog has a line under "Unreleased", with a{' '}<strong>Migration</strong>{' '}note for a rename or removal;</li>
<li>keyboard use, screen reader names, dark mode and right-to-left still work;</li>
<li>no size budget was raised without a comment that names what was added.</li></ul>
<h2 id="principles">What we look for</h2>
<ul><li><strong>Accessible first.</strong>{' '}WCAG 2.2 AA in every theme and surface.</li>
<li><strong>Every framework.</strong>{' '}Elements are web components; wrappers are generated, never written by hand.</li>
<li><strong>Pay for what you use.</strong>{' '}One element per module, no new runtime dependencies.</li>
<li><strong>The platform first.</strong>{' '}Native{' '}<code>&lt;dialog&gt;</code>, popover, form association and CSS before script. See{' '}<a href="/docs/browser-support">browser support</a>.</li></ul>
<h2 id="more">Read more</h2>
<ul><li><a href="https://github.com/axxra/prismora/blob/main/CONTRIBUTING.md">CONTRIBUTING.md</a>: the full checklist.</li>
<li><a href="https://github.com/axxra/prismora/blob/main/AGENTS.md">AGENTS.md</a>: the map of the code base and its conventions, for people and AI agents.</li>
<li><a href="https://github.com/axxra/prismora/blob/main/ROADMAP.md">ROADMAP.md</a>: what each coming release is for.</li>
<li><a href="https://github.com/axxra/prismora/blob/main/CODE_OF_CONDUCT.md">Code of Conduct</a>{' '}and{' '}<a href="https://github.com/axxra/prismora/blob/main/SECURITY.md">security policy</a>.</li></ul></>
  )
}
