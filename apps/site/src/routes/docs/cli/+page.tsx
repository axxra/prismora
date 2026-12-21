import { Code } from '#lib/components/Code.tsx'
import { SITE_URL } from '@prismora/elements/version'
import { HARMONIES } from '@prismora/elements/color'
import { FRAMEWORKS } from '@prismora/elements/catalog'
import { DEFAULT_THEME, EXPORT_FORMATS, MOTION_LEVELS, SURFACES } from '@prismora/elements/theme'
import { DENSITY_PRESETS, FONT_PAIRINGS, RADIUS_PRESETS } from '@prismora/elements/tokens'

export default function CliPage() {
  return (<>
<h1>CLI reference</h1>
<p>Use <code>prismora add dashboard --framework fyrqo --json</code> to preview the TSX route and its support files. Choose <code>fyrqo</code> in the MCP tools for the same format. On a new Fyrqo starter, init adds theme generation to the dev and build scripts. Custom scripts stay intact.</p>
<p>In a Fyrqo project, <code>prismora add dashboard --write</code> creates <code>dashboard/+page.tsx</code> under the configured routes folder. The server renders the template and an island connects its controls. Run <code>fyrqo sync</code> before typechecking.</p>
<p>Run <code>fyrqo build</code> to measure the page. The dashboard includes charts, tables and their controls. It can exceed the default 30 KB JavaScript budget. Remove unused sections or set an explicit application budget after measuring, for example <code>budgets: {'{ clientJs: 96 }'}</code> in <code>fyrqo.config.ts</code>.</p>
<p><code>@prismora/cli</code>{' '}(the{' '}<code>prismora</code>{' '}command) runs on Node 20+ and Bun. Run it with{' '}<code>npx @prismora/cli &lt;command&gt;</code>, or as{' '}<code>prismora</code>{' '}once it is installed. Every command takes{' '}<code>--json</code>{' '}(machine-readable output, for scripts and agents),{' '}<code>--cwd &lt;dir&gt;</code>{' '}(run in another folder) and{' '}<code>--help</code>;{' '}<code>prismora --version</code>{' '}prints the version.</p>
<Code code={`npx @prismora/cli init                         # interactive: framework, theme, files to change
npx @prismora/cli theme generate --seed "#0ea5e9" --surface glass -o theme.css
npx @prismora/cli theme build prismora.theme.ts -o theme.css
npx @prismora/cli theme import "${SITE_URL}/generator#t=1.…" -o theme.css
npx @prismora/cli add dashboard --write        # a template in your framework, into your pages folder
npx @prismora/cli doctor                      # versions, wiring, contrast audit of your theme`} />
<p>With only the default tokens imported from <code>@prismora/elements/css/theme.css</code>, a generated theme is optional. When adding a full theme to a Fyrqo layout, init removes the standalone default token import in the global app.css and preserves application rules. Preview changes with <code>bunx @prismora/cli init --dry-run</code>. An import audit recognizes literal JSX <code>innerHTML</code> and flags dynamic HTML for review. Check usage in a browser before deleting an import.</p>
<table class="pm-table"><thead><tr><th>Command</th><th>Does</th></tr></thead>
<tbody><tr><td><code>prismora init</code></td><td>Sets Prismora up in this project: detects the framework and package manager, shows every file it would change, then writes the theme config and CSS, wires the styles and the no-flash script into your app and installs the packages. Safe to run again. Options below.</td></tr>
<tr><td><code>prismora theme generate --seed &lt;colour&gt;</code></td><td>A theme from one colour, as CSS.{' '}<code>--name</code>,{' '}<code>--secondary &lt;colour&gt;</code>,{' '}<code>--surface</code>,{' '}<code>--radius</code>,{' '}<code>--density</code>,{' '}<code>--motion</code>{' '}({MOTION_LEVELS.join(', ')}),{' '}<code>--harmony</code>{' '}({HARMONIES.join(', ')}) and{' '}<code>--contrast more</code>{' '}shape it;{' '}<code>--config &lt;file&gt;</code>{' '}also writes it as a theme config.</td></tr>
<tr><td><code>prismora theme build [config]</code></td><td>Your theme config (<code>prismora.theme.ts</code>) as CSS, written to the CSS file recorded in{' '}<code>prismora.json</code>{' '}unless{' '}<code>-o</code>{' '}says otherwise.</td></tr>
<tr><td><code>prismora theme import &lt;link or code&gt;</code></td><td>A theme shared from the{' '}<a href="/generator">generator</a>{' '}as CSS;{' '}<code>--config &lt;file&gt;</code>{' '}also writes its config.</td></tr>
<tr><td><code>prismora theme export [config] --format &lt;format&gt;</code></td><td>Your theme for another tool:{' '}{EXPORT_FORMATS.map((f) => f.id).join(', ')}.</td></tr>
<tr><td><code>prismora add &lt;name&gt;</code></td><td>Code for a component, a page template or{' '}<code>app-shell</code>{' '}in your framework (<code>--framework</code>{' '}picks another: {FRAMEWORKS.join(', ')}).{' '}<code>--write</code>{' '}puts a template in your pages folder, with its data and behaviour files, and the app shell in{' '}<code>components/</code>. Never replaces a file unless you pass{' '}<code>--force</code>.</td></tr>
<tr><td><code>prismora list [components|patterns]</code></td><td>Every component (tag, category, summary) or every template.</td></tr>
<tr><td><code>prismora tokens &lt;query&gt;</code></td><td>Finds design tokens by name, category or value:{' '}<code>prismora tokens "accent hover"</code>.</td></tr>
<tr><td><code>prismora validate &lt;file…&gt;</code></td><td>Checks markup against the component API (unknown tags, attributes and values). Exit code 1 on errors.</td></tr>
<tr><td><code>prismora doctor [config] [--imports]</code></td><td>Checks the project: packages installed and on one version, no duplicate copies, no package that moved into <code>@prismora/elements</code>{' '}(0.7), styles, elements and no-flash script wired in, theme contrast (WCAG 2.2 AA) and theme CSS up to date with its config. Exit code 1 on failures;{' '}<code>--offline</code>{' '}skips the check for a newer release.</td></tr>
<tr><td><code>prismora update</code></td><td>Moves every{' '}<code>@prismora/*</code>{' '}package to one version (<code>--to &lt;version&gt;</code>, latest by default), then rebuilds the theme CSS.{' '}<code>--dry-run</code>{' '}shows the command and changes nothing.</td></tr></tbody></table>
<p>Where a command writes a file,{' '}<code>-o</code>{' '}(<code>--out &lt;file&gt;</code>) names it; without it the result is printed.</p>
<h3 id="import-audit">Find registrations that can move closer to a feature</h3>
<Code code={`prismora doctor --imports --offline --json
prismora doctor --imports --allow-imports @prismora/elements/button,@prismora/elements/list`} />
<p>The optional audit reads source files and leaves every registration in place. The <code>imports</code> result lists page files, the importing file, affected entries, tags and suggested imports. It checks local imports, ancestor layouts and the component manifest. For example, <code>pm-list-item</code> comes from <code>@prismora/elements/list</code>.</p>
<p>The root package’s <code>imports</code> map can point exact keys and patterns such as <code>#lib/*.js</code> to local files or element modules. Conditional mappings stay uncertain. For local source aliases, the audit also reads <code>compilerOptions.paths</code> in the project’s <code>tsconfig.json</code> or, if absent, <code>jsconfig.json</code>. Exact keys take precedence, then the longest matching prefix. The scanner tries fallback paths in order. Relative JSON configs inside the project can supply inherited paths, including legacy <code>baseUrl</code> settings. It skips package-based config inheritance and paths outside the project.</p>
<Code code={`{
  "compilerOptions": {
    "paths": { "@ui/*": ["./src/components/*"] }
  }
}`} />
<p>With this mapping, <code>import '@ui/controls'</code> can reach registrations in <code>src/components/controls.ts</code>. The audit does not change how your bundler resolves aliases.</p>
<p>Review <code>all</code> for a package-wide registration, <code>shared</code> for a registration loaded earlier or more widely than its tags and <code>missing</code> for markup with no matching import in the graph. The JSON field <code>usedBy</code> lists pages with matching tags. An empty list means the scanner found no literal tag for a side-effect import. <code>deferredBy</code> lists pages where it found the tag only through dynamic imports.</p>
<p>Starting at conventional application entries, the audit follows explicit local imports into other project folders. It skips symbolic links, hidden files, generated output and dependencies. It reads source text without running your modules. If a link leads to a shared workspace, check the registrations there separately.</p>
<p>One unresolved file can affect many pages. The terminal groups these checks under the file that needs review. With <code>--json</code>, each entry in <code>imports.findings</code> keeps its own routes. Look for <code>reasons</code> on the source and <code>blockedBy</code> on the findings that depend on it. Resolve the source first, then run the audit again. A definite missing registration on another page still appears separately.</p>
<p>Move a side-effect import to the island that needs it only after checking direct links and client navigation. Keep shared shell and server-rendered controls registered. Dynamic tags, runtime icons, custom resolution and implicit dependencies can need code the scan cannot see. Check <code>uncertain</code> entries manually. A registration reachable only through an optional import might run after the tag is displayed, or never run. A standalone App component is checked when no conventional entry exists. Use <code>--allow-imports</code> for intentional registration paths. Findings are advisory.</p>
<p>Without a bundler, run <code>init</code> first. Pages written by <code>prismora add dashboard --write</code> reuse the standalone script and include the template icons in the HTML. Start a local HTTP server in the project root to try the page with its generated JavaScript files. For deployment, include the referenced assets and modules. Bundler projects keep named imports.</p>
<h3 id="cli-init">Options of init</h3>
<p>For a new bundled app, <code>init</code> loads <code>@prismora/elements/css/foundation-core.css</code>, any selected font pairing and your generated theme. Standalone HTML uses <code>core.css</code> to include every component class. Existing stylesheet imports stay in place. See <a href="/docs/theming#stylesheets">the stylesheet options</a>.</p>
<table class="pm-table"><thead><tr><th>Option</th><th>Does</th></tr></thead>
<tbody><tr><td><code>-y</code>,{' '}<code>--yes</code></td><td>No questions: applies the flags given and the defaults. Needed where there is no terminal; without it,{' '}<code>init</code>{' '}prints the plan and exits with code 1.</td></tr>
<tr><td><code>-f</code>,{' '}<code>--framework &lt;name&gt;</code></td><td>The framework, when you do not want the detected one (see{' '}<a href="/docs/frameworks">Frameworks</a>;{' '}<code>prismora init --help</code>{' '}lists the names).</td></tr>
<tr><td><code>--seed &lt;colour&gt;</code></td><td>Brand colour, any CSS colour (default{' '}<code>{String(DEFAULT_THEME.seed)}</code>).</td></tr>
<tr><td><code>--surface</code></td><td>{SURFACES.join(', ')}</td></tr>
<tr><td><code>--radius</code>{' '}·{' '}<code>--density</code></td><td>Numbers: the base corner radius in pixels (0–40, default 8) · the density (0.6–1.6, default 1). The older names ({Object.keys(RADIUS_PRESETS).join(', ')} · {Object.keys(DENSITY_PRESETS).join(', ')}) still read, deprecated.</td></tr>
<tr><td><code>--font</code></td><td>The font pairing: {Object.keys(FONT_PAIRINGS).join(', ')}.</td></tr>
<tr><td><code>--mode</code>{' '}·{' '}<code>--mobile</code></td><td>system, light, dark{' '}·{' '}native or web layout on phones.</td></tr>
<tr><td><code>--css &lt;file&gt;</code>{' '}·{' '}<code>--dir &lt;folder&gt;</code></td><td>Where the theme CSS goes: a file, or a folder for{' '}<code>prismora.theme.css</code>.</td></tr>
<tr><td><code>--no-install</code>{' '}·{' '}<code>--no-wire</code></td><td>Do not run the package manager · do not edit app files (prints what to add).</td></tr>
<tr><td><code>--agents</code>{' '}·{' '}<code>--no-agents</code></td><td>Add (or skip) Prismora notes in{' '}<code>AGENTS.md</code>.</td></tr>
<tr><td><code>--mcp &lt;tool&gt;</code></td><td>Set up the MCP server for claude, cursor or vscode (or none).</td></tr>
<tr><td><code>--dry-run</code></td><td>Show the changes, write nothing.</td></tr></tbody></table>
  </>)
}
