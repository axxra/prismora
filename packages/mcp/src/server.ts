#!/usr/bin/env bun
/**
 * Prismora MCP server (stdio).
 *   claude mcp add prismora -- bunx @prismora/mcp
 */
import { createRequire } from 'node:module';
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import {
  FRAMEWORKS, PATTERN_IDS, SITE, generateTheme, getComponent, importThemeUrl, listComponents, scaffoldPage, scaffoldShell, searchTokens, validateMarkup,
} from './tools';

const framework = z.enum(FRAMEWORKS as [string, ...string[]]).default('html').describe('Output flavour: html, react, vue, svelte, solid or angular.');

const json = (data: unknown) => ({ content: [{ type: 'text' as const, text: JSON.stringify(data, null, 2) }] });
const fail = (e: unknown) => ({ isError: true, content: [{ type: 'text' as const, text: e instanceof Error ? e.message : String(e) }] });

export function createServer() {
  const server = new McpServer(
    { name: 'prismora', version: (createRequire(import.meta.url)('../package.json') as { version: string }).version },
    {
      instructions: `Prismora is a framework-agnostic design system (<pm-*> web components + --pm-* tokens, wrappers for React/Vue/Svelte/Solid).
Workflow: list_components → get_component (with your framework) → write markup → validate_markup. Never hard-code colours; use search_tokens.
Shared attributes on every component: variant, tone, size, surface, radius, density, motion. Docs: ${SITE}/llms.txt`,
    },
  );

  const ro = { readOnlyHint: true, openWorldHint: false } as const;
  // Loosely typed on purpose: the SDK's generic ToolCallback inference over zod shapes costs >3 GB in tsc.
  // Inputs are still validated at runtime by the zod schemas below.
  // biome-ignore lint/suspicious/noExplicitAny: see above
  type Args = any;
  const tool = server.registerTool.bind(server) as unknown as (
    name: string,
    config: { title: string; description: string; inputSchema?: Record<string, unknown>; annotations?: typeof ro },
    cb: (args: Args) => Promise<unknown>,
  ) => void;

  tool('list_components', {
    title: 'List components',
    description: 'All Prismora components with tag, wrapper name, category and one-line summary.',
    annotations: ro,
  }, async () => json(listComponents()));

  tool('get_component', {
    title: 'Get component API',
    description: 'Full API (attributes with enums/defaults, events, slots, CSS parts, methods) plus an idiomatic example for the requested framework.',
    inputSchema: { name: z.string().describe('Tag or name: "pm-button", "button", "Button", "RadioGroup"…'), framework },
    annotations: ro,
  }, async ({ name, framework: fw }) => {
    try { return json(getComponent(name, fw as never)); } catch (e) { return fail(e); }
  });

  tool('search_tokens', {
    title: 'Search design tokens',
    description: 'Find --pm-* CSS custom properties by name or purpose (e.g. "muted text", "card background", "danger border", "spacing", "focus ring").',
    inputSchema: { query: z.string(), limit: z.number().int().min(1).max(100).default(25) },
    annotations: ro,
  }, async ({ query, limit }) => json(searchTokens(query, limit)));

  tool('generate_theme', {
    title: 'Generate theme',
    description: 'Generate theme CSS from a seed colour, with a WCAG contrast audit and a generator share URL. Same engine as the online generator.',
    inputSchema: {
      seed: z.string().describe('Brand colour: hex, rgb(), hsl() or oklch().'),
      name: z.string().optional(),
      secondary: z.string().optional(),
      harmony: z.enum(['mono', 'analogous', 'complementary', 'triadic', 'split']).optional(),
      neutralChroma: z.number().min(0).max(0.05).optional(),
      contrast: z.enum(['normal', 'more']).optional(),
      surface: z.enum(['flat', 'outline', 'gradient', 'glass', 'neumorphic']).optional(),
      radius: z.enum(['none', 'sharp', 'rounded', 'soft', 'pill']).optional(),
      density: z.enum(['compact', 'comfortable', 'spacious']).optional(),
      motion: z.enum(['none', 'reduced', 'full']).optional(),
      themes: z.record(z.string(), z.object({ seed: z.string().optional(), scheme: z.enum(['both', 'light', 'dark']).optional() }).passthrough()).optional()
        .describe('Extra named themes, e.g. { "midnight": { "seed": "#8b5cf6", "scheme": "dark" } }'),
      includeCss: z.boolean().default(true),
    },
    annotations: ro,
  }, async ({ includeCss, ...config }) => {
    try {
      const r = await generateTheme(config as never);
      return json({ ...r, css: includeCss ? r.css : `(${r.css.length} chars omitted)` });
    } catch (e) { return fail(e); }
  });

  tool('import_theme_url', {
    title: 'Import generator link',
    description: `Turn a theme generator share link (${SITE}/generator#t=1.…) or bare code into its config and CSS.`,
    inputSchema: { url: z.string() },
    annotations: ro,
  }, async ({ url }) => {
    try { return json(await importThemeUrl(url)); } catch (e) { return fail(e); }
  });

  tool('validate_markup', {
    title: 'Validate markup',
    description: 'Check HTML or JSX using Prismora: unknown tags, invalid attribute values, missing labels, broken id references, hard-coded colours.',
    inputSchema: { markup: z.string() },
    annotations: ro,
  }, async ({ markup }) => json(validateMarkup(markup)));

  tool('scaffold_page', {
    title: 'Scaffold page',
    description: `Starter page built from Prismora components. Returns the page code and, for templates with working controls, \`files\`: a data module and a behaviour module the page imports. Patterns: ${PATTERN_IDS.join(', ')}.`,
    inputSchema: { pattern: z.enum(PATTERN_IDS as [string, ...string[]]), framework },
    annotations: ro,
  }, async ({ pattern, framework: fw }) => {
    try { return json(scaffoldPage(pattern, fw as never)); } catch (e) { return fail(e); }
  });

  tool('scaffold_app_shell', {
    title: 'Scaffold app shell',
    description: 'Layout component for an app: sidebar navigation, app bar and the place for the page (pm-app). Responsive on the web; tab bar and labelled rail in native mode. Use it once, around the pages.',
    inputSchema: { framework },
    annotations: ro,
  }, async ({ framework: fw }) => {
    try { return json(scaffoldShell(fw as never)); } catch (e) { return fail(e); }
  });

  return server;
}

if (import.meta.main) {
  await createServer().connect(new StdioServerTransport());
}
