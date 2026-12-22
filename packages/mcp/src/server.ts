#!/usr/bin/env bun
/**
 * Prismora MCP server (stdio).
 *   claude mcp add prismora -- bunx @prismora/mcp
 */
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { HARMONIES } from '@prismora/elements/color';
import { MANIFEST } from '@prismora/elements/manifest';
import { MOTION_SCALE, STYLE_COLORS, STYLE_CONTROLS, STYLE_GROUPS, SURFACES, type ParamId, type StyleControl } from '@prismora/elements/theme';
import { DENSITY_PRESETS, RADIUS_ALIASES } from '@prismora/elements/tokens';
import { isKey } from '@prismora/elements/utils/validate';
import {
  FRAMEWORKS, PATTERN_IDS, SITE, VERSION, aiUiKit, generateTheme, getComponent, importThemeUrl, listComponents, scaffoldPage, scaffoldShell, searchTokens, validateAiUi, validateMarkup,
} from './tools';

const framework = z.enum([...FRAMEWORKS, 'fyrqo']).default('html').describe(`Output flavour: fyrqo, ${FRAMEWORKS.slice(0, -1).join(', ')} or ${FRAMEWORKS.at(-1)}.`);
/** The frameworks with a wrapper (@prismora/elements/<framework>), as names: React/Vue/… */
const WRAPPERS = FRAMEWORKS.filter((f) => f !== 'html').map((f) => f[0]!.toUpperCase() + f.slice(1)).join('/');
/** The values of a shared attribute, from the manifest (which takes them from the tokens). */
const context = <K extends string>(name: string, aliases: Readonly<Record<K, unknown>>) =>
  z.enum((MANIFEST.contextAttributes[name] ?? []).filter((k): k is K => isKey(aliases, k)));
const numeric = (c: StyleControl) => z.number().min(c.min).max(c.max).describe(`${c.about} Default ${c.default}${c.unit}.`);
const control = (id: ParamId) => numeric(STYLE_CONTROLS.find((c) => c.id === id)!);

// Keep small results readable. For long schemas whitespace alone can double the response.
const json = (data: unknown) => {
  const compact = JSON.stringify(data);
  return { content: [{ type: 'text' as const, text: compact.length > 12_000 ? compact : JSON.stringify(data, null, 2) }] };
};
const includeCssOption = z.boolean().default(false).describe('Include the full stylesheet. For a small reply use the CLI command in the result.');
const fail = (e: unknown) => ({ isError: true, content: [{ type: 'text' as const, text: e instanceof Error ? e.message : String(e) }] });

export function createServer() {
  const server = new McpServer(
    { name: 'prismora', version: VERSION },
    {
      instructions: `Prismora is a framework-agnostic design system (<pm-*> web components + --pm-* tokens, wrappers for ${WRAPPERS}), in one npm package: @prismora/elements (CSS at @prismora/elements/css, theme at /theme, wrappers at /react, /vue, /svelte, /solid, /angular).
Workflow: list_components → get_component (with your framework) → write markup → validate_markup. Never hard-code colours; use search_tokens.
Check get_component for supported attributes and values before using variant, tone, size, surface, radius, density or motion. They vary by element. Docs: ${SITE}/llms.txt`,
    },
  );

  const ro = { readOnlyHint: true, openWorldHint: false } as const;
  // Infer the validated arguments directly. The SDK's full ToolCallback inference costs >3 GB in tsc.
  const tool = server.registerTool.bind(server) as unknown as <S extends Record<string, z.ZodType>>(
    name: string,
    config: { title: string; description: string; inputSchema?: S; annotations?: typeof ro },
    cb: (args: { [K in keyof S]: z.output<S[K]> }) => Promise<ReturnType<typeof json> | ReturnType<typeof fail>>,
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
    try { return json(getComponent(name, fw)); } catch (e) { return fail(e); }
  });

  tool('search_tokens', {
    title: 'Search design tokens',
    description: 'Find --pm-* CSS custom properties by name or purpose (e.g. "muted text", "card background", "danger border", "spacing", "focus ring").',
    inputSchema: { query: z.string(), limit: z.number().int().min(1).max(100).default(25) },
    annotations: ro,
  }, async ({ query, limit }) => json(searchTokens(query, limit)));

  // The style controls of @prismora/elements/theme, per group: light and shadows, borders, and what each surface is made of.
  const styleSchema = Object.fromEntries(STYLE_GROUPS.map((group) => [group, z.object({
    ...Object.fromEntries(STYLE_CONTROLS.filter((c) => c.group === group).map((c) => [c.key, numeric(c).optional()])),
    ...Object.fromEntries(STYLE_COLORS.filter((c) => c.group === group).map((c) => [c.key, z.string().optional().describe(`${c.about} Default: ${c.default}.`)])),
  }).optional()]));

  tool('generate_theme', {
    title: 'Generate theme',
    description: 'Generate theme CSS from a seed colour, with a WCAG contrast audit and a generator share URL. Same engine as the online generator.',
    inputSchema: {
      seed: z.string().describe('Brand colour: hex, rgb(), hsl() or oklch().'),
      name: z.string().optional(),
      secondary: z.string().optional(),
      harmony: z.enum(HARMONIES).optional(),
      neutralChroma: z.number().min(0).max(0.05).optional(),
      contrast: z.enum(['normal', 'more']).optional(),
      surface: z.enum(SURFACES).optional(),
      ...styleSchema,
      // Numbers (the parameters); the older names still read, deprecated.
      radius: z.union([control('radius.base'), styleSchema.radius!.unwrap(), context('radius', RADIUS_ALIASES)]).optional(),
      density: z.union([control('space.density'), context('density', DENSITY_PRESETS)]).optional(),
      motion: z.union([control('motion.speed'), styleSchema.motion!.unwrap(), context('motion', MOTION_SCALE)]).optional(),
      themes: z.record(z.string(), z.object({ seed: z.string().optional(), scheme: z.enum(['both', 'light', 'dark']).optional() }).passthrough()).optional()
        .describe('Extra named themes, e.g. { "midnight": { "seed": "#8b5cf6", "scheme": "dark" } }'),
      includeCss: includeCssOption,
    },
    annotations: ro,
  }, async ({ includeCss, ...config }) => {
    try {
      const r = await generateTheme(config);
      return json({ ...r, css: includeCss ? r.css : undefined, cssChars: r.css.length, write: `npx @prismora/cli theme import '${r.shareUrl}' -o prismora.theme.css` });
    } catch (e) { return fail(e); }
  });

  tool('import_theme_url', {
    title: 'Import generator link',
    description: `Turn a theme generator share link (${SITE}/generator#t=1.…) or bare code into its config and CSS.`,
    inputSchema: { url: z.string(), includeCss: includeCssOption },
    annotations: ro,
  }, async ({ url, includeCss }) => {
    try {
      const r = await importThemeUrl(url);
      return json({ ...r, css: includeCss ? r.css : undefined, cssChars: r.css.length, write: "npx @prismora/cli theme import '<share-url>' -o prismora.theme.css" });
    } catch (e) { return fail(e); }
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
    inputSchema: {
      pattern: z.enum(PATTERN_IDS as [string, ...string[]]), framework,
      part: z.enum(['auto', 'page', 'files', 'all']).default('auto').describe('Large templates return the page and file paths first. Ask for files separately or choose all for a single large response.'),
    },
    annotations: ro,
  }, async ({ pattern, framework: fw, part }) => {
    try {
      const page = scaffoldPage(pattern, fw);
      if (part === 'files') return json({ files: page.files });
      if (part === 'all' || (part === 'auto' && JSON.stringify(page).length < 48_000)) return json(page);
      return json({
        ...page, files: page.files.map(({ path, shared }) => ({ path, shared })),
        next: page.files.length ? { tool: 'scaffold_page', arguments: { pattern, framework: fw, part: 'files' } } : undefined,
      });
    } catch (e) { return fail(e); }
  });

  tool('scaffold_app_shell', {
    title: 'Scaffold app shell',
    description: 'Layout component for an app: sidebar navigation, app bar and the place for the page (pm-app). Responsive on the web; tab bar and labelled rail in native mode. Use it once, around the pages.',
    inputSchema: { framework },
    annotations: ro,
  }, async ({ framework: fw }) => {
    try { return json(scaffoldShell(fw)); } catch (e) { return fail(e); }
  });

  const aiPolicy = {
    actions: z.array(z.object({ name: z.string(), about: z.string(), params: z.string().optional() })).optional().describe('Named actions handled by the app. An empty list disables actions and forms.'),
    types: z.array(z.string()).optional().describe('Only these component types, including required parent and child types. An empty list disables all components.'),
  };

  tool('ai_ui_kit', {
    title: 'AI answers as components',
    description: 'For apps with an AI chat: the system prompt (and optionally the tool definition) that lets the app\'s model answer with Prismora components (cards, stats, tables, charts, steps, forms) instead of plain text, and how to show the answer with <pm-ai-response>.',
    inputSchema: {
      ...aiPolicy,
      compact: z.boolean().default(false).describe('Omit prompt examples and descriptions. Actions and forms require declared actions in both modes.'),
      tool: z.boolean().default(false).describe('Also return the show_ui tool definition (JSON Schema) for APIs with tool use.'),
    },
    annotations: ro,
  }, async (options) => {
    try { return json(aiUiKit(options)); } catch (e) { return fail(e); }
  });

  tool('validate_ai_ui', {
    title: 'Validate AI answer components',
    description: 'Check the JSON of answer components (a ```ui block or the input of the show_ui tool) against the catalogue: unknown components, props of the wrong kind, addresses that are not allowed.',
    inputSchema: { ...aiPolicy, ui: z.string().describe('One component, a list of components or { "ui": [...] }. Pass the same types and actions to enforce a policy. Omit both to check the entire catalogue.') },
    annotations: ro,
  }, async ({ ui, ...policy }) => {
    try { return json(validateAiUi(ui, policy)); } catch (e) { return fail(e); }
  });

  return server;
}

if (import.meta.main) {
  await createServer().connect(new StdioServerTransport());
}
