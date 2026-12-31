import { Code } from '#lib/components/Code.tsx'
import { SIZES, VARIANTS } from '@prismora/elements/base'
import { ROLES } from '@prismora/elements/color'
import { FRAMEWORKS } from '@prismora/elements/catalog'
import { SURFACES } from '@prismora/elements/theme'

export default function AiPage() {
  return (
    <><h1>AI, MCP &amp; CLI</h1>
<p class="pm-lead">Prismora is designed so coding agents can build correct UI on the first try: one predictable API, machine-readable manifests, and tools that validate their output.</p>
<h2 id="machine-readable-sources">Machine-readable sources</h2>
<table class="pm-table"><thead><tr><th>Resource</th><th>Contents</th></tr></thead>
<tbody><tr><td><a href="/llms.txt"><code>/llms.txt</code></a></td><td>A short index of the docs and the core rules for agents.</td></tr>
<tr><td><a href="/docs/theming.md"><code>/docs/theming.md</code></a></td><td>A guide as Markdown: every page under <code>/docs</code> has one at its address with <code>.md</code>.</td></tr>
<tr><td><a href="/llms-full.txt"><code>/llms-full.txt</code></a></td><td>Every component with its attributes, properties, enums, events, slots, parts and examples, then all guides.</td></tr>
<tr><td><code>@prismora/elements/components.json</code></td><td>The same API as JSON: the source for wrappers, docs and the MCP server.</td></tr>
<tr><td><code>@prismora/elements/custom-elements.json</code></td><td>The standard Custom Elements Manifest, for editors, Storybook and frameworks: attributes with their values, and events with the type of their detail.</td></tr></tbody></table>
<h2 id="mcp-server">MCP server</h2>
<p>Give Claude Code, Cursor or any MCP client direct access to the design system:</p>
<Code code={`claude mcp add prismora -- npx -y @prismora/mcp

# or in an mcp.json
{ "mcpServers": { "prismora": { "command": "bunx", "args": ["@prismora/mcp"] } } }`} />
<table class="pm-table"><thead><tr><th>Tool</th><th>Does</th></tr></thead>
<tbody><tr><td><code>list_components</code></td><td>Lists every component with a one-line summary.</td></tr>
<tr><td><code>get_component</code></td><td>Returns the full API plus a usage snippet for a framework ({FRAMEWORKS.join(', ')}). <code>styles</code> lists the style sheets that the classes in the snippet need.</td></tr>
<tr><td><code>search_tokens</code></td><td>Finds design tokens by name or purpose.</td></tr>
<tr><td><code>generate_theme</code></td><td>Returns the config, contrast report, share link and a CLI command that writes the CSS. Set <code>includeCss</code> to <code>true</code> for the full stylesheet.</td></tr>
<tr><td><code>import_theme_url</code></td><td>Reads a shared config and checks contrast. Ask for <code>includeCss</code> to include the stylesheet.</td></tr>
<tr><td><code>validate_markup</code></td><td>Flags unknown tags, invalid attribute values and missing labels.</td></tr>
<tr><td><code>scaffold_page</code></td><td>A whole page from any template (see{' '}<a href="/examples">Templates</a>), in your framework. The code imports the style sheets of its classes, and <code>styles</code> lists them. Large templates list their data and behaviour files and provide a <code>next</code> call. Request <code>part="files"</code> for those files or <code>part="all"</code> for the full result.</td></tr>
<tr><td><code>scaffold_app_shell</code></td><td>The app shell as a layout component: sidebar, app bar and the place for your pages.</td></tr>
<tr><td><code>ai_ui_kit</code></td><td>Get a prompt and tool for <a href="/docs/ai-responses">component responses</a>. Pass <code>compact</code> for shorter instructions and <code>types</code> and <code>actions</code> to limit the catalogue.</td></tr>
<tr><td><code>validate_ai_ui</code></td><td>Check the answer with the same <code>types</code> and <code>actions</code>. An empty list permits none.</td></tr></tbody></table>
<h2 id="cli">CLI</h2>
<p>See the <a href="/docs/cli">CLI reference</a> for setup, flags, template generation and troubleshooting.</p>
<h2 id="drop-in-agent-instructions">Drop-in agent instructions</h2>
<p>Paste this into your project's{' '}<code>AGENTS.md</code>{' '}or{' '}<code>CLAUDE.md</code>:</p>
<Code code={`## UI: Prismora
- Use Prismora components (<pm-*> / @prismora/elements/<framework>) and tokens (--pm-*); never hard-code colours, radii or shadows.
- Check the element’s attributes, properties and accepted values with get_component before writing markup. Common options include variant (${VARIANTS.join('|')}), tone (${ROLES.join('|')}),
  size (${SIZES.join('|')}), surface (${SURFACES.join('|')}), radius, density, motion.
- Every form control needs a label (label="…"); icon-only buttons need label="…".
- Before writing a component, read its API: MCP get_component, or /llms-full.txt.
- Validate generated markup with MCP validate_markup.`} /></>
  )
}
