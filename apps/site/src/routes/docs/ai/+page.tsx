import { Code } from '#lib/components/Code.tsx'
import { SIZES, VARIANTS } from '@prismora/elements/base'
import { SITE_URL } from '@prismora/elements/version'
import { HARMONIES, ROLES } from '@prismora/elements/color'
import { FRAMEWORKS } from '@prismora/elements/catalog'
import { DEFAULT_THEME, EXPORT_FORMATS, MOTION_LEVELS, SURFACES } from '@prismora/elements/theme'
import { DENSITY_PRESETS, FONT_PAIRINGS, RADIUS_PRESETS } from '@prismora/elements/tokens'

export default function AiPage() {
  return (
    <><h1>AI, MCP &amp; CLI</h1>
<p class="pm-lead">Prismora is designed so coding agents can build correct UI on the first try: one predictable API, machine-readable manifests, and tools that validate their output.</p>
<h2 id="machine-readable-sources">Machine-readable sources</h2>
<table class="pm-table"><thead><tr><th>Resource</th><th>Contents</th></tr></thead>
<tbody><tr><td><a href="/llms.txt"><code>/llms.txt</code></a></td><td>A short index of the docs and the core rules for agents.</td></tr>
<tr><td><a href="/llms-full.txt"><code>/llms-full.txt</code></a></td><td>Every component with its attributes, enums, events, slots, parts and examples.</td></tr>
<tr><td><code>@prismora/elements/components.json</code></td><td>The same API as JSON: the source for wrappers, docs and the MCP server.</td></tr>
<tr><td><code>@prismora/elements/custom-elements.json</code></td><td>The standard Custom Elements Manifest (IDE and Storybook tooling).</td></tr></tbody></table>
<h2 id="mcp-server">MCP server</h2>
<p>Give Claude Code, Cursor or any MCP client direct access to the design system:</p>
<Code code={`claude mcp add prismora -- npx -y @prismora/mcp

# or in an mcp.json
{ "mcpServers": { "prismora": { "command": "bunx", "args": ["@prismora/mcp"] } } }`} />
<table class="pm-table"><thead><tr><th>Tool</th><th>Does</th></tr></thead>
<tbody><tr><td><code>list_components</code></td><td>Lists every component with a one-line summary.</td></tr>
<tr><td><code>get_component</code></td><td>Returns the full API plus a usage snippet for a framework ({FRAMEWORKS.join(', ')}).</td></tr>
<tr><td><code>search_tokens</code></td><td>Finds design tokens by name or purpose.</td></tr>
<tr><td><code>generate_theme</code></td><td>Seed and options → theme CSS plus a contrast report.</td></tr>
<tr><td><code>import_theme_url</code></td><td>Turns a generator share link into a config and CSS.</td></tr>
<tr><td><code>validate_markup</code></td><td>Flags unknown tags, invalid attribute values and missing labels.</td></tr>
<tr><td><code>scaffold_page</code></td><td>A whole page from any template (see{' '}<a href="/examples">Templates</a>), in your framework. Templates with working controls also return their data and behaviour files.</td></tr>
<tr><td><code>scaffold_app_shell</code></td><td>The app shell as a layout component: sidebar, app bar and the place for your pages.</td></tr>
<tr><td><code>ai_ui_kit</code></td><td>For an app with its own AI chat: the prompt and tool that let its model{' '}<a href="/docs/ai-responses">answer with components</a>.</td></tr>
<tr><td><code>validate_ai_ui</code></td><td>Checks the components of such an answer against the catalogue.</td></tr></tbody></table>
<h2 id="cli">CLI</h2>
<p><code>@prismora/cli</code>{' '}(the{' '}<code>prismora</code>{' '}command) runs on Node 20+ and Bun. Run it with{' '}<code>npx @prismora/cli &lt;command&gt;</code>, or as{' '}<code>prismora</code>{' '}once it is installed. Every command takes{' '}<code>--json</code>{' '}(machine-readable output, for scripts and agents),{' '}<code>--cwd &lt;dir&gt;</code>{' '}(run in another folder) and{' '}<code>--help</code>;{' '}<code>prismora --version</code>{' '}prints the version.</p>
<Code code={`npx @prismora/cli init                         # interactive: framework, theme, files to change
npx @prismora/cli theme generate --seed "#0ea5e9" --surface glass -o theme.css
npx @prismora/cli theme build prismora.theme.ts -o theme.css
npx @prismora/cli theme import "${SITE_URL}/generator#t=1.…" -o theme.css
npx @prismora/cli add dashboard --write        # a template in your framework, into your pages folder
npx @prismora/cli doctor                      # versions, wiring, contrast audit of your theme`} />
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
<tr><td><code>prismora doctor [config]</code></td><td>Checks the project: packages installed and on one version, no duplicate copies, no package that moved into <code>@prismora/elements</code>{' '}(0.7), styles, elements and no-flash script wired in, theme contrast (WCAG 2.2 AA) and theme CSS up to date with its config. Exit code 1 on failures;{' '}<code>--offline</code>{' '}skips the check for a newer release.</td></tr>
<tr><td><code>prismora update</code></td><td>Moves every{' '}<code>@prismora/*</code>{' '}package to one version (<code>--to &lt;version&gt;</code>, latest by default), then rebuilds the theme CSS.{' '}<code>--dry-run</code>{' '}shows the command and changes nothing.</td></tr></tbody></table>
<p>Where a command writes a file,{' '}<code>-o</code>{' '}(<code>--out &lt;file&gt;</code>) names it; without it the result is printed.</p>
<h3 id="cli-init">Options of init</h3>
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
<h2 id="drop-in-agent-instructions">Drop-in agent instructions</h2>
<p>Paste this into your project's{' '}<code>AGENTS.md</code>{' '}or{' '}<code>CLAUDE.md</code>:</p>
<Code code={`## UI: Prismora
- Use Prismora components (<pm-*> / @prismora/<framework>) and tokens (--pm-*); never hard-code colours, radii or shadows.
- Shared props on every component: variant (${VARIANTS.join('|')}), tone (${ROLES.join('|')}),
  size (${SIZES.join('|')}), surface (${SURFACES.join('|')}), radius, density, motion.
- Every form control needs a label (label="…"); icon-only buttons need label="…".
- Before writing a component, read its API: MCP get_component, or /llms-full.txt.
- Validate generated markup with MCP validate_markup.`} /></>
  )
}
