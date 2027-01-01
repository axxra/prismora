import { Code } from '#lib/components/Code.tsx'
import { SIZES, VARIANTS } from '@prismora/elements/base'
import { ROLES } from '@prismora/elements/color'
import { FRAMEWORKS } from '@prismora/elements/catalog'
import { SURFACES } from '@prismora/elements/theme'

/** What an assistant reads, from the shortest to the longest. */
const READ = [
  { title: 'Rules and index', body: 'How to write Prismora markup, then a list of all guides and components.', href: '/llms.txt', name: '/llms.txt' },
  { title: 'One guide as Markdown', body: 'Every page under /docs has one: add .md to its address.', href: '/docs/theming.md', name: '/docs/theming.md' },
  { title: 'Everything in one file', body: 'Every component with its attributes, properties, events, slots, parts and examples, then all guides.', href: '/llms-full.txt', name: '/llms-full.txt' },
  { title: 'MCP server', body: 'Tools that look up an element, write a page or a theme, and check the markup.', href: '#mcp-server', name: 'npx -y @prismora/mcp' },
] as const;

export default function AiPage() {
  return (
    <><h1>AI, MCP &amp; CLI</h1>
<p class="pm-lead">Prismora is designed so coding agents can build correct UI on the first try: one predictable API, machine-readable manifests, and tools that validate their output.</p>
<h2 id="machine-readable-sources">What an assistant reads</h2>
<ul class="pm-grid" data-fit data-min="lg" role="list">{READ.map((r) => (
<li class="pm-card" data-interactive><h3 class="pm-text-lg"><a class="pm-card-link" href={r.href}>{r.title}</a></h3><p>{r.body}</p><p><code>{r.name}</code></p></li>))}</ul>
<p>The package holds the same API as data, for the installed version:</p>
<table class="pm-table"><thead><tr><th>File</th><th>Contents</th></tr></thead>
<tbody><tr><td><code>@prismora/elements/components.json</code></td><td>Every element as JSON: the source for wrappers, docs and the MCP server.</td></tr>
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
