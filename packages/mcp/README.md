# @prismora/mcp

Prismora MCP server: component APIs, tokens, theme generation and markup validation for AI coding agents.

```sh
claude mcp add prismora -- npx -y @prismora/mcp
```

Any MCP client works: run `npx -y @prismora/mcp` as a stdio server. Tools: `list_components`, `get_component`,
`search_tokens`, `generate_theme`, `validate_markup`, `scaffold_page` and more.

The code of `get_component`, `scaffold_page` and `scaffold_app_shell` imports the style sheets of its classes. `styles` lists them.
The theme tools return a config, audit and write command. Ask for `includeCss: true` to receive the entire stylesheet.
For a large `scaffold_page` result, follow `next` with `part: "files"` to get its support modules, or request
`part: "all"`. Use `ai_ui_kit` with `compact: true` and a `types` list to request a smaller schema.

The same tools as plain functions, for scripts and your own agents: `import { getComponent, validateMarkup } from
'@prismora/mcp/tools'` (no server, no MCP SDK).

Documentation: [www.prismora.design/docs/ai](https://www.prismora.design/docs/ai) · Part of [Prismora](https://github.com/axxra/prismora), one seed, every theme. MIT licence.
