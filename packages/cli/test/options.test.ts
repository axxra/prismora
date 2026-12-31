/** Every option of the command line does something, or the command says that it has none of that name. */
import { describe, expect, test } from 'bun:test';
import { chmodSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { generateTheme } from '@prismora/mcp/tools';
import { COMMANDS, OPTIONS, parseCommandLine } from '../src/command';
import { BIN, HTML, cli, pkg, tree, workspace, write } from './workspace';

const { root, project } = workspace('options');
const names = Object.keys(COMMANDS) as (keyof typeof COMMANDS)[];

test('an option that a command does not read is refused, with its name', () => {
  for (const name of names) {
    const { options } = COMMANDS[name];
    for (const [option, { type }] of Object.entries(OPTIONS)) {
      const args = [...name.split(' '), `--${option}`, ...(type === 'string' ? ['1'] : [])];
      if (['json', 'cwd', 'help', 'version', ...options].includes(option)) expect(() => parseCommandLine(args), args.join(' ')).not.toThrow();
      else expect(() => parseCommandLine(args), args.join(' ')).toThrow(`prismora ${name} has no --${option}.`);
    }
  }
  expect(() => parseCommandLine(['add', 'card', 'button'])).toThrow('prismora add takes one name, so "button" is too much.');
  expect(() => parseCommandLine(['init', 'vue'])).toThrow('prismora init takes no name, so "vue" is too much.');
  expect(() => parseCommandLine(['init', '--surfase', 'glass'])).toThrow('Did you mean --surface?');
});

test('an option without effect beside another one, or for this name, is refused with what to write', () => {
  const dir = project('no-effect', { 'package.json': pkg({ react: '19' }), 'pages/a.html': HTML });
  const before = tree(dir);
  for (const [args, says] of [
    [['init', '--yes', '--no-install', '--dir', 'styles', '--css', 'src/look.css'], 'Pass --css <file> or --dir <folder>, not both'],
    [['add', 'button', '--write'], 'prismora add button -o <file>'],
    [['validate', 'pages'], 'pages is a folder. Name the files to check'],
    [['validate', 'missing.html'], 'missing.html is not there. Name the files to check'],
  ] as const) {
    const r = cli(dir, [...args]);
    expect(r.code, args.join(' ')).toBe(1);
    expect(r.err).toContain(says);
  }
  expect(tree(dir)).toEqual(before);
});

test('the docs and the help name only options that their command has', () => {
  const repo = join(import.meta.dir, '../../..');
  const files = ['README.md', 'docs/*.md', 'packages/*/README.md', 'packages/{cli,mcp}/src/*.ts', 'apps/site/src/**/*.{ts,tsx}'].flatMap((glob) => [...new Bun.Glob(glob).scanSync(repo)]);
  let seen = 0;
  for (const file of files) {
    for (const [, line = ''] of readFileSync(join(repo, file), 'utf8').matchAll(/(?:@prismora\/cli|\bprismora) ((?:init|theme|add|list|tokens|validate|doctor|update)\b.*?)(?=[`#·]|prismora |$)/gm)) {
      const name = names.find((command) => line.startsWith(command));
      const known: readonly string[] = [...(name ? COMMANDS[name].options : names.filter((n) => n.startsWith('theme')).flatMap((n) => COMMANDS[n].options)), 'json', 'cwd', 'help'];
      for (const [, option = ''] of line.split(/<\/code>|\\n/)[0]!.matchAll(/ --([a-z-]+)/g)) {
        seen++;
        expect(known, `${file}: prismora ${line}`).toContain(option);
      }
    }
  }
  expect(seen).toBeGreaterThan(30);
});

/** The options of a command, each with the arguments that show what it does, and the files that takes. */
type Shown = readonly string[] | { args: readonly string[]; files: Record<string, string> };
type Cases = { [C in keyof typeof COMMANDS]: { files: Record<string, string>; args: readonly string[]; options: Record<(typeof COMMANDS)[C]['options'][number], Shown> } };

const THEME = "import { defineTheme } from '@prismora/elements/theme';\nexport default defineTheme({ name: 'mine', seed: '#0f766e' });\n";
const APP = { 'package.json': pkg({ react: '19' }), 'tsconfig.json': '{}', 'index.html': HTML, 'src/main.tsx': '\n' };
const theme = {
  name: ['--name', 'brand'], seed: ['--seed', '#0f766e'], secondary: ['--secondary', '#f97316'], surface: ['--surface', 'glass'], radius: ['--radius', '2'], density: ['--density', '1.2'],
  motion: ['--motion', '0.5'], harmony: ['--harmony', 'triadic'], contrast: ['--contrast', 'more'], font: ['--font', 'editorial'],
} as const;
const LINK = (await generateTheme({ seed: '#0f766e' })).shareUrl;
const mine = { 'mine.css': '.mine { color: red }\n' };
const CASES: Cases = {
  init: {
    files: APP, args: ['--yes', '--no-install'],
    options: {
      ...theme, force: { args: ['--css', 'mine.css', '--force'], files: { ...APP, ...mine } }, 'dry-run': ['--dry-run'], yes: ['--yes'], framework: ['--framework', 'vue'], mode: ['--mode', 'dark'],
      mobile: ['--mobile', 'web'], css: ['--css', 'src/theme.css'], dir: ['--dir', 'styles'], 'no-install': ['--no-install'], 'no-wire': ['--no-wire'],
      agents: ['--agents'], 'no-agents': { args: ['--no-agents'], files: { ...APP, 'AGENTS.md': '# Notes\n' } }, mcp: ['--mcp', 'claude'],
    },
  },
  'theme generate': {
    files: {}, args: ['--seed', '#3366ff'],
    options: { ...theme, force: { args: ['-o', 'mine.css', '--force'], files: mine }, 'dry-run': ['-o', 'theme.css', '--dry-run'], out: ['-o', 'theme.css'], config: ['--config', 'prismora.theme.ts'] },
  },
  'theme build': {
    files: { 'prismora.theme.ts': THEME, 'other.ts': THEME.replace('#0f766e', '#f97316') }, args: [],
    options: {
      force: { args: ['-o', 'mine.css', '--force'], files: { 'prismora.theme.ts': THEME, ...mine } }, 'dry-run': ['-o', 'theme.css', '--dry-run'], out: ['-o', 'theme.css'], config: ['--config', 'other.ts'],
      split: { args: ['-o', 'theme.css', '--split'], files: { 'prismora.theme.ts': THEME.replace('seed:', "themes: { ocean: { seed: '#0277bd' } }, seed:") } },
      'no-split': { args: ['--no-split'], files: { 'prismora.theme.ts': THEME, 'prismora.json': '{ "css": "theme.css", "split": true }\n' } },
      'no-switches': ['-o', 'theme.css', '--no-switches'],
      switches: { args: ['--switches'], files: { 'prismora.theme.ts': THEME, 'prismora.json': '{ "css": "theme.css", "switches": false }\n' } },
    },
  },
  'theme import': {
    files: {}, args: [LINK],
    options: { force: { args: ['-o', 'mine.css', '--force'], files: mine }, 'dry-run': ['-o', 'theme.css', '--dry-run'], out: ['-o', 'theme.css'], config: ['--config', 'prismora.theme.ts'] },
  },
  'theme export': {
    files: { 'prismora.theme.ts': THEME, 'other.ts': THEME.replace('#0f766e', '#f97316') }, args: ['--format', 'css'],
    options: {
      force: { args: ['-o', 'mine.css', '--force'], files: { 'prismora.theme.ts': THEME, ...mine } }, 'dry-run': ['-o', 'theme.css', '--dry-run'], out: ['-o', 'theme.css'], config: ['--config', 'other.ts'],
      format: ['--format', 'scss'],
    },
  },
  add: {
    files: APP, args: ['pricing'],
    options: { force: { args: ['-o', 'mine.css', '--force'], files: { ...APP, ...mine } }, 'dry-run': ['--write', '--dry-run'], framework: ['--framework', 'vue'], out: ['-o', 'Pricing.tsx'], write: ['--write'] },
  },
  list: { files: {}, args: [], options: {} },
  tokens: { files: {}, args: ['accent'], options: {} },
  validate: { files: APP, args: ['index.html'], options: {} },
  doctor: {
    files: { ...APP, 'prismora.theme.ts': THEME, 'other.ts': THEME.replace('#0f766e', '#f97316'), 'src/main.tsx': "import '@prismora/elements/button';\n" }, args: [],
    options: { config: ['--config', 'other.ts'], imports: ['--imports'], 'allow-imports': ['--imports', '--allow-imports', '@prismora/elements/button'], offline: ['--offline'] },
  },
  update: { files: { 'package.json': pkg({ '@prismora/elements': '0.16.1' }) }, args: ['--dry-run'], options: { to: ['--to', '0.16.1'], 'dry-run': ['--dry-run'] } },
};

// `init` and `update` run the package manager: this one only writes down what it was asked.
write(root, 'bin/npm', '#!/bin/sh\necho "$@" >> installed.txt\n');
chmodSync(join(root, 'bin/npm'), 0o755);

/** What a command did in a project: how it ended, what it said, and the files that are there now. */
async function result(files: Record<string, string>, folder: string, args: readonly string[]) {
  const dir = project(folder, files);
  const run = Bun.spawn([process.execPath, BIN, ...args], {
    cwd: dir, stdin: 'ignore', stdout: 'pipe', stderr: 'pipe',
    env: { ...process.env, PATH: `${join(root, 'bin')}:${process.env['PATH']}`, NO_COLOR: '1', PRISMORA_OFFLINE: '1', npm_config_user_agent: '' },
  });
  const [out, err, code] = await Promise.all([new Response(run.stdout).text(), new Response(run.stderr).text(), run.exited]);
  return { code, out: out.replaceAll(dir, ''), err: err.replaceAll(dir, ''), files: tree(dir) };
}
/** The arguments without an option and its value. */
function without(args: readonly string[], option: keyof typeof OPTIONS) {
  const at = args.findLastIndex((arg) => arg === `--${option}` || (option === 'out' && arg === '-o'));
  return args.toSpliced(at, OPTIONS[option].type === 'string' ? 2 : 1);
}

describe('each option a command takes changes what it does', () => {
  for (const name of names) {
    const { files, args, options } = CASES[name];
    const cases = Object.entries(options).filter(([option]) => option !== 'offline'); // The tests never ask the registry.
    if (!cases.length) continue;
    const shows = async ([key, shown]: (typeof cases)[number], i: number) => {
      const option = key as keyof typeof OPTIONS;
      const given = 'args' in shown ? shown : { args: shown, files };
      const line = [...name.split(' '), ...(args.includes(`--${option}`) ? without(args, option) : args), ...given.args];
      const [before, after] = await Promise.all([result(given.files, `${name}-${i}-without`, without(line, option)), result(given.files, `${name}-${i}`, line)]);
      expect(after, line.join(' ')).not.toEqual(before);
      expect(after.err, line.join(' ')).not.toContain('✗');
    };
    // Three options at a time: each starts the CLI twice, and a small machine cannot hold them all.
    test(name, async () => { for (let i = 0; i < cases.length; i += 3) await Promise.all(cases.slice(i, i + 3).map((one, n) => shows(one, i + n))); });
  }
});
