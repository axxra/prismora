#!/usr/bin/env node
/** Command-line entry of the MCP server (stdio). `npx @prismora/mcp` or `bunx @prismora/mcp`. */
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { createServer } from './server';

await createServer().connect(new StdioServerTransport());
