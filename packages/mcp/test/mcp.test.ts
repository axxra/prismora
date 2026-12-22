import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { buildThemeCss } from '@prismora/elements/theme';
import manifest from '@prismora/elements/components.json' with { type: 'json' };
import { CATALOG } from '@prismora/elements/catalog';
import { uiPrompt, uiTool } from '@prismora/elements/ai';
import {
  FRAMEWORKS, PATTERN_IDS, VERSION, aiUiKit, generateTheme, getComponent, importThemeUrl, listComponents, scaffoldPage, searchTokens, validateAiUi, validateMarkup,
} from '../src/tools';

describe('tools', () => {
  test('list_components covers the manifest', () => {
    const list = listComponents();
    expect(list.length).toBe(manifest.components.length);
    expect(list.length).toBeGreaterThanOrEqual(72);
    // Every element has a catalog entry (category + demo), so docs, llms.txt and MCP never miss one.
    expect(manifest.components.map((c) => c.tag).filter((t) => !CATALOG.some((e) => e.tag === t))).toEqual([]);
    expect(list.find((c) => c.tag === 'pm-tab')?.childOf).toBe('pm-tabs');
  });

  test('get_component resolves names and frameworks', () => {
    const c = getComponent('RadioGroup', 'react');
    expect(c.tag).toBe('pm-radio-group');
    expect(c.children).toEqual(['pm-radio']);
    expect(c.example).toContain("from '@prismora/elements/react'");
    expect(c.events.find((e) => e.name === 'pm-change')?.prop).toBe('onPmChange');
    expect(() => getComponent('pm-buton')).toThrow(/Unknown component/);
  });

  test('search_tokens understands purpose words', () => {
    expect(searchTokens('muted text').map((t) => t.name)).toContain('--pm-color-fg-muted');
    expect(searchTokens('focus ring').slice(0, 2).map((t) => t.name)).toEqual(expect.arrayContaining(['--pm-ring']));
    expect(searchTokens('spacing').some((t) => t.name === '--pm-space-4')).toBe(true);
    expect(searchTokens('constructor __proto__')).toEqual([]);
  });

  test('the kit and validator preserve empty restrictions and unwrap tool input once', () => {
    const empty = aiUiKit({ types: [], actions: [], tool: true });
    expect(empty.prompt).toBe(uiPrompt({ types: [] }));
    expect(empty.tool).toEqual(uiTool({ types: [], actions: [] }));
    expect(empty.types).toEqual([]);
    expect(aiUiKit({ tool: true }).tool).toEqual(uiTool({ actions: [] }));
    const ui = [{ type: 'divider' }];
    expect(validateAiUi({ ui: { ui } }).valid).toBe(false);
    expect(validateAiUi({ ui }, { types: [] }).valid).toBe(false);
    expect(validateAiUi({ ui }, { types: ['divider'] }).valid).toBe(true);
  });

  test('generate_theme matches the theme compiler and round-trips its share URL', async () => {
    const r = await generateTheme({ seed: '#0ea5e9', surface: 'glass' });
    expect(r.css).toBe(buildThemeCss(r.config));
    expect(r.audit.failures).toEqual([]);
    const back = await importThemeUrl(r.shareUrl);
    expect(back.config).toEqual(r.config);
    expect(back.css).toBe(r.css);
  });

  test('validate_markup catches common agent mistakes', () => {
    const v = validateMarkup(`
<pm-buton>Save</pm-buton>
<pm-button variant="primary" icon>★</pm-button>
<pm-input type="email"></pm-input>
<pm-switch></pm-switch>
<pm-card style="background: #fff">ok</pm-card>
<pm-tooltip>Help</pm-tooltip>
<button popovertarget="nope">Open</button>`);
    const msgs = v.issues.map((i) => i.message).join('\n');
    expect(v.valid).toBe(false);
    expect(msgs).toContain('Unknown element <pm-buton>');
    expect(msgs).toContain('variant="primary" is not valid');
    expect(msgs).toContain('Icon-only');
    expect(msgs).toContain('<pm-input> needs label');
    expect(msgs).toContain('<pm-switch> needs a text label');
    expect(msgs).toContain('Hard-coded colour');
    expect(msgs).toContain('needs for=');
    expect(msgs).toContain('popovertarget="nope"');
  });

  test('validate_markup accepts correct markup and JSX wrappers', () => {
    const html = validateMarkup('<pm-input label="Email" type="email"></pm-input><pm-switch checked>Alerts</pm-switch><pm-button variant="soft" tone="danger">Delete</pm-button>');
    expect(html).toMatchObject({ valid: true, warnings: 0 });
    const jsx = validateMarkup('<Input label="Email" hideLabel onPmInput={(e) => set(e)} /><Button variant="ghost" className="x">Hi</Button>');
    expect(jsx).toMatchObject({ valid: true, warnings: 0 });
    expect(validateMarkup('<Button variant="huge">x</Button>').valid).toBe(false);
  });

  test('references use real IDs including forward declarations, keeping diagnostic lines stable', () => {
    const result = validateMarkup([
      '<!-- <pm-input id="hidden" /> -->',
      '<pm-tooltip for="hidden">Help</pm-tooltip>',
      '<Button data-id="fake">Save</Button>',
      '<pm-tooltip for="fake">Help</pm-tooltip>',
      '<pm-tooltip for="real">Help</pm-tooltip>',
      '<button id="real">Save</button>',
      '<img src="/picture" />',
    ].join('\n'));
    expect(result.issues.map((i) => [i.level, i.line])).toEqual([['warning', 2], ['warning', 4], ['error', 7]]);
  });

  test('every scaffolded pattern validates in every framework', () => {
    for (const p of PATTERN_IDS) {
      for (const fw of FRAMEWORKS) {
        const page = scaffoldPage(p, fw);
        const v = validateMarkup(page.code);
        expect({ p, fw, issues: v.issues }).toEqual({ p, fw, issues: [] });
      }
    }
  });

  test('every catalog demo validates', () => {
    for (const c of listComponents()) {
      const ex = getComponent(c.tag).example!;
      expect({ tag: c.tag, issues: validateMarkup(ex).issues }).toEqual({ tag: c.tag, issues: [] });
    }
  });
});

describe('stdio server', () => {
  test('lists tools and answers calls', async () => {
    const client = new Client({ name: 'test', version: '0.0.0' });
    await client.connect(new StdioClientTransport({ command: 'bun', args: [join(import.meta.dir, '../src/server.ts')] }));
    try {
      expect(client.getServerVersion()?.version).toBe(VERSION);
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name).sort()).toEqual(
        ['ai_ui_kit', 'generate_theme', 'get_component', 'import_theme_url', 'list_components', 'scaffold_app_shell', 'scaffold_page', 'search_tokens', 'validate_ai_ui', 'validate_markup'],
      );
      const res = await client.callTool({ name: 'get_component', arguments: { name: 'dialog', framework: 'vue' } });
      const data = JSON.parse((res.content as { text: string }[])[0]!.text);
      expect(data.tag).toBe('pm-dialog');
      expect(data.example).toContain('<template>');
      const bad = await client.callTool({ name: 'get_component', arguments: { name: 'nope' } });
      expect(bad.isError).toBe(true);
      const readTool = async (name: string, args: Record<string, unknown>) => {
        const result = await client.callTool({ name, arguments: args });
        expect(result.isError).not.toBe(true);
        return (result.content as { text: string }[])[0]!.text;
      };
      const compactTheme = await readTool('generate_theme', { seed: '#15803d' });
      expect(compactTheme.length).toBeLessThan(48_000);
      expect(JSON.parse(compactTheme).write).toContain('theme import');
      expect(JSON.parse(compactTheme).css).toBeUndefined();
      const url = JSON.parse(compactTheme).shareUrl;
      expect((await readTool('import_theme_url', { url })).length).toBeLessThan(48_000);
      expect(JSON.parse(await readTool('import_theme_url', { url, includeCss: true })).css).toContain('--pm-color-accent-mark');
      expect((await readTool('ai_ui_kit', { tool: true })).length).toBeLessThan(48_000);
      const inbox = await readTool('scaffold_page', { pattern: 'inbox', framework: 'html' });
      expect(inbox.length).toBeLessThan(48_000);
      const first = JSON.parse(inbox);
      const next = await readTool(first.next.tool, first.next.arguments);
      expect(next.length).toBeLessThan(48_000);
      expect(JSON.parse(next).files).toEqual(scaffoldPage('inbox').files);
      const theme = await client.callTool({ name: 'generate_theme', arguments: { seed: 'oklch(0.6 0.2 30)', includeCss: false } });
      expect(JSON.parse((theme.content as { text: string }[])[0]!.text).audit.failures).toEqual([]);
      for (const flag of ['motion', 'density', 'radius']) {
        const invalid = await client.callTool({ name: 'generate_theme', arguments: { seed: '#3366ff', [flag]: -1 } });
        expect(invalid.isError).toBe(true);
      }
      const preset = await client.callTool({ name: 'generate_theme', arguments: { seed: '#3366ff', motion: 'reduced', density: 'compact', radius: 'rounded', includeCss: false } });
      expect(preset.isError).not.toBe(true);
      // AI answers: the prompt for the app's model, and the check of what that model wrote.
      const kit = JSON.parse(((await client.callTool({ name: 'ai_ui_kit', arguments: { actions: [{ name: 'book', about: 'Book the flight' }], tool: true } })).content as { text: string }[])[0]!.text);
      expect(kit.prompt).toContain('- book: Book the flight');
      expect(kit.prompt).toContain('\nform {');
      expect(kit.tool.name).toBe('show_ui');
      expect(kit.usage).toContain('<pm-ai-response>');
      expect((await client.callTool({ name: 'ai_ui_kit', arguments: { types: ['nope'] } })).isError).toBe(true);
      const compact = await client.callTool({ name: 'ai_ui_kit', arguments: { types: ['button'], compact: true } });
      const restricted = await client.callTool({ name: 'validate_ai_ui', arguments: { ui: '{"type":"button","label":"Book","action":"book"}', actions: [] } });
      expect(compact.content).toEqual([{ type: 'text', text: JSON.stringify(aiUiKit({ types: ['button'], compact: true }), null, 2) }]);
      expect(restricted.content).toEqual([{ type: 'text', text: expect.stringContaining('undeclared action') }]);
      const check = async (ui: string) => JSON.parse(((await client.callTool({ name: 'validate_ai_ui', arguments: { ui } })).content as { text: string }[])[0]!.text);
      expect(await check('{"ui":[{"type":"stat","label":"Users","value":"12"}]}')).toEqual({ valid: true, components: 1, problems: [] });
      expect(await check('[{"type":"iframe","src":"https://example.com"},{"type":"button","label":"Go","href":"javascript:alert(1)"}]')).toMatchObject({ valid: false, components: 1 });
      expect((await check('{"type":')).problems[0]).toContain('Not valid JSON');
    } finally {
      await client.close();
    }
  }, 20000);
});
