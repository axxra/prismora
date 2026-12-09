import { Code } from '#lib/components/Code.tsx'
import { ROLES } from '@prismora/color'
import { FRAMEWORKS } from '@prismora/elements/catalog'
import { SURFACES } from '@prismora/theme'

export default function AiPage(props: Record<string, any>) {
  return (
    <><h1>AI, MCP &amp; CLI</h1>
<p class="pm-lead">Prismora is designed so coding agents can build correct UI on the first try: one predictable API, machine-readable manifests, and tools that validate their output.</p>
<h2 id="machine-readable-sources">Machine-readable sources</h2>
<table class="pm-table"><thead><tr><th>Resource</th><th>Contents</th></tr></thead>
<tbody><tr><td><a href="/llms.txt"><code>/llms.txt</code></a></td><td>A short index of the docs and the core rules for agents.</td></tr>
<tr><td><a href="/llms-full.txt"><code>/llms-full.txt</code></a></td><td>Every component with its attributes, enums, events, slots, parts and examples.</td></tr>
<tr><td><code>@prismora/elements/components.json</code></td><td>The same API as JSON: the source for wrappers, docs and the MCP server.</td></tr>
<tr><td><code>custom-elements.json</code></td><td>The standard Custom Elements Manifest (IDE and Storybook tooling).</td></tr></tbody></table>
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
<Code code={`npx @prismora/cli init                         # interactive: framework, theme, files to change
npx @prismora/cli theme generate --seed "#0ea5e9" --surface glass -o theme.css
npx @prismora/cli theme build prismora.theme.ts -o theme.css
npx @prismora/cli theme import "https://www.prismora.design/generator#t=1.…" -o theme.css
npx @prismora/cli doctor                      # contrast audit of your theme`} />
<h2 id="drop-in-agent-instructions">Drop-in agent instructions</h2>
<p>Paste this into your project's{' '}<code>AGENTS.md</code>{' '}or{' '}<code>CLAUDE.md</code>:</p>
<Code code={`## UI: Prismora
- Use Prismora components (<pm-*> / @prismora/<framework>) and tokens (--pm-*); never hard-code colours, radii or shadows.
- Shared props on every component: variant (solid|soft|outline|ghost|link), tone (${ROLES.join('|')}),
  size (xs–xl), surface (${SURFACES.join('|')}), radius, density, motion.
- Every form control needs a label (label="…"); icon-only buttons need label="…".
- Before writing a component, read its API: MCP get_component, or /llms-full.txt.
- Validate generated markup with MCP validate_markup.`} /></>
  )
}
