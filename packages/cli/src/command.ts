/** What every command shares: the options of the command line, how results and notes are printed, and errors. */
import { parseArgs } from 'node:util';
import { nearest } from '@prismora/elements/utils/nearest';
import { isKey } from '@prismora/elements/utils/validate';

export const OPTIONS = {
  out: { type: 'string', short: 'o' },
  seed: { type: 'string' },
  name: { type: 'string' },
  secondary: { type: 'string' },
  surface: { type: 'string' },
  radius: { type: 'string' },
  density: { type: 'string' },
  motion: { type: 'string' },
  harmony: { type: 'string' },
  contrast: { type: 'string' },
  framework: { type: 'string', short: 'f' },
  format: { type: 'string' },
  config: { type: 'string' },
  dir: { type: 'string' },
  css: { type: 'string' },
  font: { type: 'string' },
  mode: { type: 'string' },
  mobile: { type: 'string' },
  mcp: { type: 'string' },
  to: { type: 'string' },
  cwd: { type: 'string' },
  agents: { type: 'boolean' },
  'no-agents': { type: 'boolean' },
  'no-install': { type: 'boolean' },
  'no-wire': { type: 'boolean' },
  'dry-run': { type: 'boolean' },
  write: { type: 'boolean' },
  split: { type: 'boolean' },
  'no-split': { type: 'boolean' },
  switches: { type: 'boolean' },
  'no-switches': { type: 'boolean' },
  force: { type: 'boolean' },
  offline: { type: 'boolean' },
  imports: { type: 'boolean' },
  'allow-imports': { type: 'string' },
  yes: { type: 'boolean', short: 'y' },
  json: { type: 'boolean' },
  help: { type: 'boolean', short: 'h' },
  version: { type: 'boolean', short: 'v' },
} as const;
type Flags = ReturnType<typeof parseArgs<{ options: typeof OPTIONS; allowPositionals: true }>>['values'];
type Option = keyof typeof OPTIONS;

/** The options that say what a theme is: `init` and `theme generate` take them. */
export const THEME_FLAGS = ['name', 'seed', 'secondary', 'surface', 'radius', 'density', 'motion', 'harmony', 'contrast', 'font'] as const satisfies readonly Option[];
/** What every command that writes files takes. */
const WRITES = ['force', 'dry-run'] as const;
const EVERYWHERE: readonly string[] = ['json', 'cwd', 'help', 'version'] satisfies Option[];
/** The options that each command reads beside those of every command, and how many names may follow it. */
export const COMMANDS = {
  init: { options: [...THEME_FLAGS, ...WRITES, 'yes', 'framework', 'mode', 'mobile', 'css', 'dir', 'no-install', 'no-wire', 'agents', 'no-agents', 'mcp'], names: 0 },
  'theme generate': { options: [...THEME_FLAGS, ...WRITES, 'out', 'config'], names: 0 },
  'theme build': { options: [...WRITES, 'out', 'config', 'split', 'no-split', 'switches', 'no-switches'], names: 1 },
  'theme import': { options: [...WRITES, 'out', 'config'], names: 1 },
  'theme export': { options: [...WRITES, 'out', 'config', 'format'], names: 1 },
  add: { options: [...WRITES, 'framework', 'out', 'write'], names: 1 },
  list: { options: [], names: 1 },
  tokens: { options: [], names: Infinity },
  validate: { options: [], names: Infinity },
  doctor: { options: ['config', 'imports', 'allow-imports', 'offline'], names: 1 },
  update: { options: ['to', 'dry-run'], names: 0 },
} as const satisfies Readonly<Record<string, { options: readonly Option[]; names: number }>>;

/** Stops at an option that the command does not read: ignored, it would do something else than what was asked for. */
function known(values: Flags, [cmd = '', ...args]: readonly string[]) {
  if (values.help || values.version) return;
  const name = cmd === 'theme' ? `theme ${args.shift() ?? ''}` : cmd === 'upgrade' ? 'update' : cmd;
  if (!isKey(COMMANDS, name)) return;
  const { options, names } = COMMANDS[name];
  const wrong = Object.keys(values).find((option) => !EVERYWHERE.includes(option) && !options.some((o) => o === option));
  const help = `Run prismora ${cmd} --help for what it takes.`;
  if (wrong) throw new CliError(`prismora ${name} has no --${wrong}. ${help}`);
  if (args.length > names) throw new CliError(`prismora ${name} takes ${names ? 'one name' : 'no name'}, so "${args[names]}" is too much. ${help}`);
}
/** Set by main() with parseCommandLine (inside the error handler, so a mistyped flag is one clear line, not a stack trace). */
export let flags: Flags = {};
export let positionals: string[] = [];

export function parseCommandLine(args: string[]) {
  try {
    const r = parseArgs({ args, allowPositionals: true, options: OPTIONS });
    flags = r.values;
    positionals = r.positionals;
  } catch (e) {
    const code = e instanceof Error && 'code' in e ? String(e.code) : '';
    if (!(e instanceof Error) || !code.startsWith('ERR_PARSE_ARGS')) throw e;
    const message = e.message.replace(/\. To specify.*/s, '').replace(/\.$/, '');
    const meant = code === 'ERR_PARSE_ARGS_UNKNOWN_OPTION' ? nearest(/--([\w-]+)/.exec(message)?.[1] ?? '', Object.keys(OPTIONS)) : undefined;
    throw new CliError(`${message}. ${meant ? `Did you mean --${meant}? ` : ''}Run prismora --help for the options.`);
  }
  known(flags, positionals);
}

export class CliError extends Error {}
export const out = (text: string) => process.stdout.write(text.endsWith('\n') ? text : `${text}\n`);
export const info = (text: string) => { if (!flags.json) process.stderr.write(`${text}\n`); };
export const emit = (data: unknown, human: () => string) => out(flags.json ? JSON.stringify(data, null, 2) : human());
