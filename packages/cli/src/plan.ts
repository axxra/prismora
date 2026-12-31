/**
 * What `prismora init` would change in a project: the theme config and CSS, prismora.json, the app's files, the notes for
 * AI agents and the MCP server. `prismora doctor` reads the same plan to say what is not set up.
 */
import { existsSync } from 'node:fs';
import { join, posix } from 'node:path';
import { FONT_PAIRINGS } from '@prismora/elements/tokens';
import type { ThemeConfig } from '@prismora/elements/theme';
import { isKey, isRecord } from '@prismora/elements/utils/validate';
import { SITE_URL } from '@prismora/elements/version';
import { bringAnswers } from './answers';
import { type Change, type Changes, changesIn } from './changes';
import { type Output, backupName, indentOf, loses } from './files';
import { CLI_PACKAGE, type InitOptions, KINDS, type Kind, type Project, SETTINGS_VERSION, type Settings, canReadTs, cliCommand, defaultOptions, themeConfig, themeCss, themeSource } from './init';
import { themeOutputs } from './theme-files';
import { MARK, SHEETS, fyrqoPaths, layersBeside, nextAppDir, nextPagesDir, nuxtBase, wire } from './wire';

interface Theme {
  /** The project's own theme config. The CSS is built from it, never from the answers. */
  existing?: ThemeConfig | undefined;
  /** The options of this run that describe a theme: a project with a theme config of its own does not take them. */
  given?: readonly string[];
}

/** The fonts that the app loads: the ones its theme names. A theme that names none keeps what an earlier run set up. */
function fontOf(p: Project, answer: InitOptions['font'], existing?: ThemeConfig): InitOptions['font'] {
  if (!p.themeFile) return answer;
  const font = existing?.typography?.font;
  return isKey(FONT_PAIRINGS, font) ? font : p.settings.font ?? (existing ? 'system' : answer);
}

/**
 * The changes init would make, and the answers that count: a project that is set up already keeps what init cannot
 * change in its files. When the project's theme config could not be loaded, its theme CSS is left as it is.
 */
export function plan(p: Project, answers: InitOptions, { existing, given = [] }: Theme = {}): { changes: Change[]; options: InitOptions } {
  const changes = changesIn(p.cwd);
  const { read, edit, create, manual, todo } = changes;
  const there = (file: string) => existsSync(join(p.cwd, file));
  // The CSS is only written from a config that could be read. Without one, the file that is there may hold only overrides.
  const generated = !p.themeFile || !!existing;
  const sheets = generated ? SHEETS.generated : SHEETS.default;
  let o: InitOptions = { ...answers, font: fontOf(p, answers.font, existing), css: generated ? answers.css : p.settings.css ?? answers.css };
  if (o.wire) o = bringAnswers(p, o, changes, sheets);

  // A .ts config is only written when this runtime can read it back (theme build, doctor); older Node gets .mjs.
  const configFile = p.themeFile ?? (p.ts && canReadTs() ? 'prismora.theme.ts' : 'prismora.theme.mjs');
  const writeCss = (css: Output, summary: string) => {
    if (there(css.file)) edit(css.file, css.content, summary, loses({ ...css, file: join(p.cwd, css.file) }) ? backupName(css.file, p.cwd) : undefined);
    else create(css.file, css.content, summary);
  };
  if (!p.themeFile) {
    const config = themeConfig(o);
    create(configFile, themeSource(config, configFile), 'theme config (edit it, then run prismora theme build)');
    writeCss(themeCss(o.css, undefined, config), 'generated theme CSS');
  } else {
    const kept = `Kept your ${p.themeFile}`;
    const notUsed = given.length ? ` ${given.map((name) => `--${name}`).join(', ')} ${given.length > 1 ? 'are' : 'is'} not used: change the theme in ${p.themeFile}.` : '';
    // The project keeps how it has them written: a stylesheet for each named theme, without the switches.
    if (existing) for (const css of themeOutputs(o.css, existing, p.settings)) writeCss(css, `theme CSS built from ${p.themeFile}`);
    manual(`${existing ? `${kept}: the theme CSS comes from it.` : `${kept}, but it could not be read here, so ${o.css} was left alone. Run prismora theme build to check it.`}${notUsed}`);
  }
  const before = p.settings.css;
  const unused = before && before !== o.css ? [before, layersBeside(before)].filter((file) => file !== layersBeside(o.css) && there(file)) : [];
  if (unused.length) manual(`Nothing that init knows loads ${unused.join(' or ')} any more. Delete ${unused.length > 1 ? 'them' : 'it'} when your app does not either.`);

  const settings: Settings = {
    $schema: `${SITE_URL}/schema/prismora.json`, version: SETTINGS_VERSION, framework: o.kind, theme: configFile, css: o.css,
    pages: p.settings.framework === o.kind && p.settings.pages ? p.settings.pages : defaultPagesDir(p, o.kind), font: o.font, mode: o.mode, mobile: o.mobile,
  };
  const json = (value: object) => `${JSON.stringify(value, null, 2)}\n`;
  if (there('prismora.json')) edit('prismora.json', json({ ...p.settingsJson, ...settings }), 'project settings for prismora add');
  else create('prismora.json', json(settings), 'project settings for prismora add');

  if (!generated && !there(o.css)) todo('Fix the theme config, then run init again to add the styles.');
  else if (o.wire) wire(p, o, changes, sheets);
  else todo(`Load ${MARK}/${sheets.foundation} and your theme CSS, and inline noFlashScript from @prismora/elements/theme in <head>.`);

  if (o.agents) {
    const file = there('AGENTS.md') || !there('CLAUDE.md') ? 'AGENTS.md' : 'CLAUDE.md';
    const cur = read(file);
    const notes = agentsNotes(o, configFile, cliCommand(p, CLI_PACKAGE in p.deps || (o.install && p.hasPkg)));
    // What versions before 0.12.1 wrote does not mark the end.
    const block = [/<!-- prismora -->[\s\S]*?<!-- \/prismora -->\n?/, /<!-- prismora -->\n## UI: Prismora design system\n\n- Use Prismora components .*\n- Never hard-code .*\n- API reference: .*\n- Start screens from a template: .*\n?/].find((re) => re.test(cur));
    if (block) edit(file, cur.replace(block, () => notes), 'refresh the managed Prismora notes');
    else if (!cur) create(file, notes, 'notes for AI coding agents');
    else if (!cur.includes('<!-- prismora -->')) edit(file, `${cur}${cur.endsWith('\n') ? '' : '\n'}\n${notes}`, 'notes for AI coding agents');
  }
  if (o.mcp !== 'none') mcpServer(o.mcp, changes);
  return { changes: changes.list(), options: o };
}

/** The folder of a new page, from the project's folder. */
function defaultPagesDir(p: Project, kind: Kind) {
  switch (kind) {
    case 'next': return nextAppDir(p.cwd) ?? nextPagesDir(p.cwd) ?? 'app';
    case 'react-router': return 'app/routes';
    case 'tanstack-start': case 'solid-start': case 'qwik': return 'src/routes';
    case 'lit': return '.';
    case 'nuxt': return posix.join(nuxtBase(p.cwd), 'pages');
    case 'fyrqo': {
      const { layout } = fyrqoPaths(p);
      return layout ? posix.dirname(layout) : 'src/routes';
    }
    case 'sveltekit': return 'src/routes';
    case 'astro': return 'src/pages';
    case 'angular': return 'src/app';
    case 'html': return '.';
    default: return existsSync(join(p.cwd, 'src')) ? 'src/pages' : 'pages';
  }
}

/**
 * What is not set up yet in the app's files (styles, elements, no-flash script, custom-element setting): the edits that
 * init would make, with their file, and the steps it leaves to a person.
 */
export function wiringGaps(p: Project, kind: Kind): { file?: string; summary: string }[] {
  const s = p.settings;
  const o = defaultOptions(p, { kind, mode: s.mode ?? 'system', mobile: s.mobile ?? 'web', font: s.font ?? 'system', agents: false, mcp: 'none', wire: true });
  const changes = changesIn(p.cwd);
  wire(p, o, changes, SHEETS.default);
  return changes.list().flatMap((c) => {
    if (c.type === 'manual') return c.todo ? [{ summary: c.summary }] : [];
    // The starter page init creates in an empty folder is an offer, not something missing.
    return c.type === 'create' && c.file === 'index.html' ? [] : [{ file: c.file, summary: c.summary }];
  });
}

/** `run` is how this project starts the CLI. */
function agentsNotes(o: InitOptions, configFile: string, run: string) {
  const fw = KINDS[o.kind];
  const audit = `- Trace registrations with \`${run} doctor --imports --json\`. Check uncertain or lazy imports in a browser before changing them.`;
  if (o.kind === 'fyrqo') return `<!-- prismora -->
## Prismora with Fyrqo

- Use server-rendered TSX in +page.tsx. Import the foundation, font and generated theme once in the root layout.
- For controls, start a component module with \`'use island'\` and import each element it uses, for example \`import '@prismora/elements/button'\`. Mount that component with \`client:load\` for immediate interaction.
- Change \`${configFile}\` and run \`${run} theme build\`. Use --pm-* tokens. Never edit \`${o.css}\`.
- Check the app budget before adding a full template. The dashboard can exceed the default JavaScript budget. Keep only the controls you need.
- Preview a route with \`${run} add dashboard --framework fyrqo --json\`. Use --write instead of --json to write the route and its data and behaviour files together.
${audit}
- Check \`bunx fyrqo sync\`, \`bunx tsc --noEmit\` and \`bun run build\`. See ${SITE_URL}/docs/frameworks#fyrqo.
<!-- /prismora -->
`;
  return `<!-- prismora -->
## UI: Prismora design system

- Use Prismora components (\`<pm-*>\` elements${fw.wrapper && fw.fw !== 'solid' && fw.fw !== 'angular' ? ` or the ${fw.wrapper} wrappers` : ''}) and layout classes (\`pm-stack\`, \`pm-cluster\`, \`pm-grid\`, \`pm-container\`) before writing custom UI.
- Never hard-code colours, spacing or radii: use \`--pm-*\` tokens. To change the theme, edit \`${configFile}\` and run \`${run} theme build\` (writes \`${o.css}\`); never edit the generated CSS.
- Elements bring their own styles. A component class that you write (\`pm-card\`, \`pm-site-header\`) needs its style sheet. \`${run} doctor\` names the import when it is missing.
${audit}
- API reference: ${SITE_URL}/llms.txt (or the MCP server: \`npx -y @prismora/mcp\`). Validate markup with \`${run} validate <file>\`.
- Start screens from a template: \`${run} list patterns\`, then \`${run} add <pattern> --framework ${fw.fw}\`.
<!-- /prismora -->
`;
}

/** The Prismora MCP server in the settings of an editor or agent. */
function mcpServer(tool: Exclude<InitOptions['mcp'], 'none'>, { read, edit, create, manual }: Changes) {
  const file = { claude: '.mcp.json', cursor: '.cursor/mcp.json', vscode: '.vscode/mcp.json' }[tool];
  const key = tool === 'vscode' ? 'servers' : 'mcpServers';
  const server = { ...(tool === 'vscode' ? { type: 'stdio' } : {}), command: 'npx', args: ['-y', '@prismora/mcp'] };
  const why = 'Prismora MCP server for AI agents';
  const text = read(file);
  const indent = indentOf(text);
  const json = (servers: object, cur: object = {}) => `${JSON.stringify({ ...cur, [key]: { ...servers, prismora: server } }, null, indent)}\n`;
  if (!text) return create(file, json({}), why);
  let cur: unknown;
  try { cur = JSON.parse(text); } catch { /* a JSON file with comments: see below */ }
  const servers = isRecord(cur) ? cur[key] ?? {} : undefined;
  if (!isRecord(cur) || !isRecord(servers)) return manual(`${file} is not plain JSON; add the server yourself:`, json({}).trimEnd());
  if (servers['prismora']) return;
  // Beside the servers that are there, whose lines stay as they are.
  const start = new RegExp(`"${key}"\\s*:\\s*\\{(?=\\s*")`, 'g');
  const entry = `"prismora": ${JSON.stringify(server, null, indent)},`.replaceAll('\n', `\n${indent}${indent}`);
  edit(file, text.match(start)?.length === 1 ? text.replace(start, (at) => `${at}\n${indent}${indent}${entry}`) : json(servers, cur), why);
}
