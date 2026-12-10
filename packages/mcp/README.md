# @prismora/mcp

Prismora MCP server: component APIs, tokens, theme generation and markup validation for AI coding agents.

```sh
claude mcp add prismora -- npx -y @prismora/mcp
```

Any MCP client works: run `npx -y @prismora/mcp` as a stdio server. Tools: `list_components`, `get_component`,
`search_tokens`, `generate_theme`, `validate_markup`, `scaffold_page` and more.

The same tools as plain functions, for scripts and your own agents: `import { getComponent, validateMarkup } from
'@prismora/mcp/tools'` (no server, no MCP SDK).

Documentation: [www.prismora.design/docs/ai](https://www.prismora.design/docs/ai) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
