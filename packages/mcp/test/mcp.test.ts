import { describe, expect, test } from 'bun:test';
import { join } from 'node:path';
import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import {
  STYLE_COLORS, STYLE_CONTROLS, STYLE_GROUPS, buildThemeCss, type PaletteOptions, type StyleOptions, type ThemeConfig, type TypeOptions, type Typography,
} from '@prismora/elements/theme';
import manifest from '@prismora/elements/components.json' with { type: 'json' };
import { CATALOG } from '@prismora/elements/catalog';
import { uiPrompt, uiTool } from '@prismora/elements/ai';
import {
  FRAMEWORKS, PATTERN_IDS, VERSION, aiUiKit, generateTheme, getComponent, importThemeUrl, listComponents, scaffoldPage, scaffoldShell, searchTokens, validateAiUi, validateMarkup,
} from '../src/tools';

describe('tools', () => {
  test('an element is found by the name it has elsewhere', () => {
    expect(listComponents().find((c) => c.tag === 'pm-toaster')?.aka).toContain('snackbar');
    for (const [name, tag] of [['snackbar', 'pm-toaster'], ['Data Grid', 'pm-data-table'], ['pm-bottom-sheet', 'pm-drawer']] as const) expect(() => getComponent(name)).toThrow(`Did you mean ${tag}?`);
    expect(validateMarkup('<pm-modal heading="Hi">Text</pm-modal>').issues.map((i) => i.message)).toEqual(['Unknown element <pm-modal>. Did you mean pm-dialog?']);
    // A slip in a real name still leads to that name.
    expect(validateMarkup('<pm-dilaog heading="Hi">Text</pm-dilaog>').issues[0]?.message).toContain('Did you mean pm-dialog?');
  });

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

  test('a theme link is read as it is pasted, and one with a part missing says so', async () => {
    const { config, shareUrl } = await generateTheme({ seed: '#0ea5e9', radius: 3 });
    const code = shareUrl.slice(shareUrl.indexOf('t=') + 2);
    for (const pasted of [code, `#t=${code}`, ` ${shareUrl}\n`, shareUrl.replace('https://', '')]) expect((await importThemeUrl(pasted)).config, pasted).toEqual(config);
    for (const cut of [shareUrl.slice(0, -20), `${code.slice(0, -9)}x${code.slice(-8)}`, '1.ä']) await expect(importThemeUrl(cut)).rejects.toThrow(/^Could not read that theme link \(.+\)\. Copy it again from the generator: a part may be missing\.$/);
    for (const none of ['', shareUrl.split('#')[0] ?? '']) await expect(importThemeUrl(none)).rejects.toThrow('No theme found in that URL');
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

  test.each([...FRAMEWORKS, 'fyrqo'] as const)('the code it gives out has no issue: %s', (fw) => {
    const given = [
      ...PATTERN_IDS.map((id) => [id, scaffoldPage(id, fw).code] as const),
      ...listComponents().map(({ tag }) => [tag, getComponent(tag, fw).example ?? ''] as const),
      ['app-shell', scaffoldShell(fw).code] as const,
    ];
    for (const [name, code] of given) expect({ name, issues: validateMarkup(code).issues }).toEqual({ name, issues: [] });
  });

  // What a person writes in a framework, and nothing is wrong with.
  test.each(Object.entries({
    'a type': 'const box = useRef<PmInput>(null);\nconst both = new Map<string, Input>();\nlet many: Array<Input | null> = [], more: Array<Input[]>;\n<Input ref={box} label="E-mail" />',
    'a typed ref beside a closed tag': 'const box = useRef<Input>(null);\n<Input label="E-mail"></Input>',
    'props that are passed on': "<Input {...props} />\n<Input label=\"E-mail\" {...register('email', { required: true })} />\n<img {...rest} />",
    'props that are passed on in Vue': '<Input v-bind="$attrs" />',
    'a comment in JSX': '<>{/* <Button variant="primary">Old</Button> */}<Button>Save</Button></>',
    'a line that is commented out': 'const a = 1; // <Button variant="primary">\n  // <Input />\nreturn <Button>Save</Button>',
    'an attribute that is commented out': '<Button /* variant="primary" */ size="sm">Save</Button>',
    'a short attribute in Svelte': '<script lang="ts">let { label } = $props();</script>\n<Input {label} bind:value transition:fade />',
    'an Astro page': "---\n// <Input />\nconst a: Array<Input> = [];\n---\n<Button client:load variant=\"soft\">Buy</Button>",
    'a field of a form elsewhere': '<form id="f"></form><pm-input label="Name" name="n" form="f"></pm-input>',
    'Angular forms': '<pm-input label="Name" formControlName="name"></pm-input><pm-input label="City" [formControl]="city" [(ngModel)]="town"></pm-input>',
    'markup in a script': `<script type="module">list.innerHTML = '<pm-input label="' + name + '"></pm-input><pm-input>';</script>`,
    'markup as a text': `<pm-code-block label="Example" code="<pm-input>"></pm-code-block>`,
    'an address with two slashes and a kind of file': '<a href=//example.com/*>Read</a> <pm-file-upload label="Photos" accept="image/*"></pm-file-upload>',
    'an apostrophe in JSX': "<Card>{open && <p>Don't {name}</p>}<Input label={t('name')} /></Card>",
    'markup in an attribute': '<Card slot={<Badge tone="success">New</Badge>} title="<pm-input>" />',
    'an image and a tooltip in Vue': '<img :src="user.photo" :alt="user.name"><img v-bind:alt="name"><pm-tooltip :for="id">Help</pm-tooltip>',
    'an image and a tooltip in Angular': '<img [src]="photo" [alt]="name"><img [attr.alt]="name"><pm-tooltip [for]="id">Help</pm-tooltip><pm-tooltip [attr.for]="id">Help</pm-tooltip>',
    'Lit': 'html`<pm-button variant="${v}" ?disabled=${off} @click=${() => this.save()}>Save</pm-button><pm-number-input label=${label} min="${min}" .value=${n}></pm-number-input>`',
    'a page that a server fills in': '<pm-button variant="<%= kind %>" size="{{ size }}">Save</pm-button><pm-tooltip for="save-<?= $id ?>">Help</pm-tooltip><pm-input label="Name" maxlength="@Model.Max"></pm-input><pm-table columns="[{% for c in columns %}…{% endfor %}]"></pm-table>',
    'JSON with quotes as entities': '<pm-table columns="[{&quot;key&quot;:&quot;name&quot;}]"></pm-table>',
    'a yes or no that says no': '<pm-nav mobile="false"></pm-nav><pm-icon name="reply" mirror="false"></pm-icon><pm-data-table label="Orders" column-menu="false"></pm-data-table>',
    'a property without an attribute': '<Command items={items} loader={(q) => find(q)} />\n<pm-command [items]="items" [renderItem]="row"></pm-command>\n<pm-command .items=${items}></pm-command>',
    'words of Angular, Alpine and htmx': '<pm-button routerLink="/a" i18n="@@save" x-show="open" hx-post="/save">Save</pm-button><pm-input label="Name" i18n-label></pm-input>',
    'components of the app': "import { Button } from '@/components/ui/button';\nimport Card, { type CardProps } from './Card';\nconst Input = styled.input``;\nfunction Tabs() {}\n<Card variant=\"big\"><Button variant=\"default\" size=\"icon\" /><Input type=\"text\" /><Tabs kind=\"x\" /></Card>",
    'names beside a type, over lines': "import type { Button } from '@prismora/elements/react';\nimport Card, {\n  type CardProps,\n  Tabs as Rooms,\n} from './own';\nimport './app.css';\nconst page = await import('./Input');\n<><Card variant=\"big\" /><Rooms size={16} /></>",
    'components of another library': "import { Img, Select as Menu } from 'other';\n<><Img src=\"/a.png\" /><Menu size={16} /></>",
  }))('correct code has no issue: %s', (_, code) => {
    expect(validateMarkup(code).issues).toEqual([]);
  });

  test.each(Object.entries({
    'after a comment': '{/* old */}\n<Button variant="huge">Save</Button>',
    'after a type': 'const box = useRef<PmInput>(null);\n<Button variant="huge">Save</Button>',
    'after a script': '<script>const a = "<b>";</script>\n<pm-button variant="huge">Save</pm-button>',
    'in an expression': '<List>\n{rows.map((r) => <Button variant="huge">{r}</Button>)}</List>',
    'in an attribute': '<Card\n  slot={<Button variant="huge">Save</Button>} />',
    'in a template string': 'const a = 1;\ntemplate: `<pm-button variant="huge">Save</pm-button>`',
    'in HTML that is a string': '<>\n<div innerHTML={"<p>\\n</p><pm-button variant=\\"huge\\">Save</pm-button>"} /></>',
    'in HTML that is a template string': '<div innerHTML={`\n<pm-button variant="huge">Save</pm-button>`} />',
    'beside props that are passed on': '<div />\n<Button {...props} variant="huge" />',
    'as a text in an expression': '<div />\n<Button variant={"huge"}>Save</Button>',
    'in an expression of Vue': '<br>\n<pm-button :variant="\'huge\'">Save</pm-button>',
    'in an expression of Angular': '<br>\n<pm-button [variant]="\'huge\'">Save</pm-button>',
    'after a handler of Lit': 'html`\n<pm-button @click=${() => this.save()} variant="huge">Save</pm-button>`',
    'on a wrapper with another name': "import { Button as Save } from '@prismora/elements/react';\n<Save variant=\"huge\">Save</Save>",
  }))('a wrong value is found: %s', (_, code) => {
    expect(validateMarkup(code).issues).toEqual([{ level: 'error', line: 2, tag: 'pm-button', message: expect.stringContaining('variant="huge" is not valid') }]);
  });

  test('every property of an element can be bound in every framework', () => {
    for (const { tag, attributes, properties } of manifest.components) {
      for (const { name } of [...attributes.map((a) => ({ name: a.property })), ...properties]) {
        const wrapper = tag.slice(3).replace(/(?:^|-)(\w)/g, (_, c: string) => c.toUpperCase());
        for (const code of [`<${wrapper} {...rest} ${name}={x} />`, `<${wrapper} v-bind="$attrs" :${name}="x" />`, `<${tag} v-bind="$attrs" [${name}]="x"></${tag}>`, `<${tag} v-bind="$attrs" .${name}=\${x}></${tag}>`]) {
          expect({ code, issues: validateMarkup(code).issues }).toEqual({ code, issues: [] });
        }
      }
    }
  });

  test('a text does not set a property that has no attribute', () => {
    expect(validateMarkup('<pm-command items="[]"></pm-command>').issues).toEqual([{ level: 'warning', line: 1, tag: 'pm-command', message: expect.stringContaining('has no attribute "items"') }]);
    expect(validateMarkup('<Input label="Name" :varient="x" />').issues[0]?.message).toContain('has no attribute ":varient"');
  });

  test('a mistyped name comes with the one it stands for', () => {
    const messages = validateMarkup('<pm-buton>Save</pm-buton><pm-button varient="soft">Save</pm-button>').issues.map((i) => i.message);
    expect(messages[0]).toContain('Did you mean pm-button?');
    expect(messages[1]).toContain('Did you mean variant?');
  });
});

/** Every option there is: the types ask for a new one here, too. */
const colours: Required<PaletteOptions> = {
  seed: '#0ea5e9', secondary: '#f97316', harmony: 'triadic', neutralChroma: 0.01, contrast: 'more',
  status: { success: '#15803d', warning: '#b45309', danger: '#b91c1c', info: '#1d4ed8' }, pins: { 'accent-9': '#7c5cff', 'neutral-1': '#ffffff' },
};
const styles = Object.fromEntries(STYLE_GROUPS.map((group) => [group, Object.fromEntries([
  ...STYLE_CONTROLS.filter((c) => c.group === group).map((c) => [c.key, c.max]), ...STYLE_COLORS.filter((c) => c.group === group).map((c) => [c.key, '#123456']),
])]));
const fonts: Required<Omit<Typography, keyof TypeOptions>> = { font: 'editorial', sans: 'Inter, sans-serif', display: 'Georgia', serif: 'Georgia, serif', mono: 'monospace', body: 'serif', growth: 1.1 };
const everything: Required<Omit<ThemeConfig, keyof StyleOptions>> = {
  ...colours, ...styles, seed: '#0ea5e9', name: 'Acme', light: colours, dark: colours, surface: 'glass', density: 0.9, radius: 12, space: { density: 1 }, icon: { size: 1.25 }, motion: 0.5,
  typography: { ...styles['typography'], ...fonts }, currentMark: 'pill', components: { button: { variant: 'soft' }, input: { tone: 'neutral' } },
  themes: { midnight: { ...colours, scheme: 'dark', typography: fonts, components: { button: { variant: 'solid' } } } },
};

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
      // The reply is the theme that was asked for. What it cannot do, it names.
      const full = JSON.parse(await readTool('generate_theme', everything));
      expect(full.config).toEqual(everything);
      expect(full.warnings).toBeUndefined();
      expect(JSON.parse(await readTool('import_theme_url', { url: full.shareUrl })).config).toEqual(everything);
      const wrong = JSON.parse(await readTool('generate_theme', { seed: '#3366ff', sufrace: 'glass', typography: { fnot: 'inter' }, components: { buton: { variant: 'soft' } } }));
      expect(wrong.warnings.toSorted()).toEqual([
        expect.stringMatching(/^components\.buton: .*Did you mean button\?/), expect.stringMatching(/^sufrace: .*Did you mean surface\?/), expect.stringMatching(/^typography\.fnot: .*Did you mean font\?/),
      ]);
      expect((await client.callTool({ name: 'generate_theme', arguments: { seed: '#3366ff', secondary: 'no colour' } })).content).toEqual([{ type: 'text', text: expect.stringContaining('theme.secondary') }]);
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
