/**
 * Writing into a project. A file that a person wrote is never replaced: the command stops before it writes anything
 * and names the file. With --force the file is replaced and a copy of it stays next to it.
 */
import { copyFileSync, existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, resolve, sep } from 'node:path';
import { isRecord } from '@prismora/elements/utils/validate';
import { CliError, flags, info, out } from './command';

/** A file that a command is about to write. */
export interface Output {
  file: string;
  content: string;
  /** Nobody edits this by hand (theme CSS and the other exports of a theme): it replaces an earlier export of its kind. */
  generated?: boolean | undefined;
  /** A page or an example is a new file: one that is there stays, whatever is in it. */
  fresh?: boolean | undefined;
  /** How to name another file, for the message: `-o <file>`. */
  option?: string | undefined;
}

/** The exports of a theme that are text: how the first line starts, and which lines below it are not indented. */
const THEME_CSS = '/* Prismora theme: ';
const TEXT_EXPORTS: readonly (readonly [start: string, lines: readonly string[]])[] = [
  [THEME_CSS, ['@layer pm.themes {', '}']],
  ['/* Prismora × Tailwind v4 ', ['@theme inline {', '}']],
  ['// Prismora — generated SCSS', ['$pm-light: (', '$pm-dark: (', ');']],
];

/** Which export of a theme a text is. Undefined for any other text, and for an export that a person added a rule to. */
function exportKind(text: string): string | undefined {
  const [first = '', ...rest] = text.split('\n');
  const known = TEXT_EXPORTS.find(([start]) => first.startsWith(start));
  if (known) return rest.every((line) => /^(\s|$)/.test(line) || known[1].includes(line)) ? known[0] : undefined;
  let json: unknown;
  try { json = JSON.parse(text); } catch { return undefined; }
  if (!isRecord(json)) return undefined;
  if (json['collection'] === 'Prismora') return 'figma';
  if (isRecord(json['semantic']) && isRecord(json['controls'])) return 'figma mode';
  if ('seed' in json) return 'config';
  // Design tokens: a light and a dark group for each theme.
  const themes = Object.values(json);
  return themes.length && themes.every((theme) => isRecord(theme) && isRecord(theme['light']) && isRecord(theme['dark'])) ? 'tokens' : undefined;
}

/** A text without what an editor on Windows adds to it: a byte order mark, CRLF. */
export const plain = (text: string) => text.replace(/^\uFEFF/, '').replaceAll('\r\n', '\n');
/** A new text for a file with what its editor added: the byte order mark, and the end of each line that was there. */
export function asIn(old: string, text: string): string {
  const crlf = new Map(old.replace(/^\uFEFF/, '').split('\n').slice(0, -1).map((line) => [line.replace(/\r$/, ''), line.endsWith('\r')]));
  // A new line ends like the one above it.
  let cr = /\r?\n/.exec(old)?.[0] === '\r\n';
  const lines = text.split('\n');
  return (old.startsWith('\uFEFF') ? '\uFEFF' : '') + lines.map((line, i) => line + (i < lines.length - 1 && (cr = crlf.get(line) ?? cr) ? '\r' : '')).join('\n');
}
/** How a JSON file indents its lines. */
export const indentOf = (json: string) => /\n([ \t]+)"/.exec(json)?.[1] ?? '  ';
const textOf = (file: string) => plain(readFileSync(file, 'utf8'));
/** Whether a file is theme CSS as `prismora theme build` writes it, with nothing added by hand. */
export const isThemeCss = (file: string) => exportKind(textOf(file)) === THEME_CSS;

/** Whether the file is there with this very content. */
export const holds = ({ file, content }: Output) => existsSync(file) && textOf(file) === content;
/** Whether writing this file loses something a person may want back. */
export function loses({ file, content, generated }: Output): boolean {
  if (!existsSync(file)) return false;
  const text = textOf(file);
  if (!text.trim() || text === content) return false;
  const kind = generated ? exportKind(text) : undefined;
  return !kind || kind !== exportKind(content);
}

/** What stands at a path itself: a link is a link, also when it leads nowhere. */
const entry = (path: string) => lstatSync(path, { throwIfNoEntry: false });

/** The name of the copy that --force keeps: `theme.css.bak`, then `theme.css.bak2`. An older copy stays, and so does a link of that name. */
export function backupName(file: string, cwd = ''): string {
  const old = readFileSync(resolve(cwd, file));
  for (let n = 1; ; n++) {
    const name = `${file}.bak${n > 1 ? n : ''}`;
    const there = entry(resolve(cwd, name));
    if (!there || (there.isFile() && readFileSync(resolve(cwd, name)).equals(old))) return name;
  }
}

/** Whether a folder holds a whole repository or workspace: its parts may share files. */
function isRoot(dir: string): boolean {
  if (existsSync(join(dir, '.git')) || existsSync(join(dir, 'pnpm-workspace.yaml'))) return true;
  const file = join(dir, 'package.json');
  try { const pkg: unknown = existsSync(file) && JSON.parse(plain(readFileSync(file, 'utf8'))); return isRecord(pkg) && !!pkg['workspaces']; } catch { return false; }
}
/** The folder of the repository or workspace that `dir` is in, or `dir` itself where there is none around it. */
export function workspaceOf(dir: string): string {
  for (let at = resolve(dir); ; at = dirname(at)) {
    if (isRoot(at)) return at;
    if (at === dirname(at)) return resolve(dir);
  }
}

/**
 * Where a file is written, with every link on the way followed, also one whose target is not there yet: writing makes
 * that target. Undefined for links that lead in a circle.
 */
function realPlace(path: string): string | undefined {
  let links = 0;
  const follow = (at: string): string | undefined => {
    if (at === dirname(at)) return at;
    const folder = follow(dirname(at));
    if (folder === undefined) return undefined;
    const place = join(folder, basename(at));
    if (!entry(place)?.isSymbolicLink()) return place;
    // As many as Linux follows.
    return ++links > 40 ? undefined : follow(resolve(folder, readlinkSync(place)));
  };
  return follow(resolve(path));
}
/**
 * Whether a file is outside the repository of this project. The project's own files (prismora.json, a linked folder) name
 * the place, and somebody else may have written them. A file or folder named on the command line can be anywhere.
 */
function isOutside(file: string): boolean {
  const below = (folder: string, path: string) => path === folder || path.startsWith(folder.endsWith(sep) ? folder : folder + sep);
  if ([flags.out, flags.css, flags.config].some((named) => named && below(resolve(named), resolve(file)))) return false;
  const here = realpathSync(process.cwd());
  let root = here;
  for (let dir = here; dir !== dirname(dir); dir = dirname(dir)) if (isRoot(dir)) { root = dir; break; }
  const place = realPlace(file);
  return place !== undefined && !below(root, place);
}

/** Why a file cannot be written at its place, also not with --force. The links come first: nothing can be asked of a circle. */
function misplaced(file: string): string | undefined {
  if (realPlace(file) === undefined) return `${file} is a link that leads in a circle.`;
  if (isOutside(file)) return `${file} is outside the project.`;
  return statSync(file, { throwIfNoEntry: false })?.isDirectory() ? `${file} is a folder.` : undefined;
}
/** Why a file cannot be written, or undefined. */
export function obstacle(output: Output): string | undefined {
  const { file, fresh } = output;
  const wrong = misplaced(file);
  if (wrong) return wrong;
  if (flags.force) return undefined;
  if (fresh && existsSync(file)) return `${file} already exists.`;
  return loses(output) ? `${file} already exists with other content.` : undefined;
}

/** Stops the command when one of these files cannot be written. Call it before the first file is written. */
export function check(outputs: readonly Output[]) {
  const blocked = outputs.filter(obstacle);
  if (!blocked.length) return;
  const it = blocked.length > 1 ? 'them' : 'it';
  const ways = [
    blocked.every((output) => output.option) ? `name another file with ${blocked[0]?.option}` : '',
    blocked.some((output) => misplaced(output.file)) ? '' : `pass --force to replace ${it} and keep a copy next to ${it}`,
  ].filter(Boolean).join(', or ');
  throw new CliError(`${blocked.map(obstacle).join(' ')} Nothing was written${ways && `: ${ways}`}.`);
}

/** Writes one file, after a copy of the old one when `backup` names it. With --dry-run it writes nothing. */
export function put(file: string, content: string, backup?: string) {
  if (flags['dry-run']) return;
  if (backup) copyFileSync(file, backup);
  mkdirSync(dirname(resolve(file)), { recursive: true });
  writeFileSync(file, content);
}

/** Edits a text file of the app: the lines that are there stay as its editor wrote them. */
export function editFile(file: string, edit: (text: string) => string) {
  const old = readFileSync(file, 'utf8');
  put(file, asIn(old, edit(plain(old))));
}

/** Writes all of these files or none. */
export function writeFiles(outputs: readonly Output[]) {
  check(outputs);
  for (const output of outputs) {
    const backup = loses(output) ? backupName(output.file) : undefined;
    put(output.file, output.content, backup);
    const size = `${(output.content.length / 1024).toFixed(1)} KB`;
    if (flags['dry-run']) info(`would write ${output.file} (${size})${backup ? `, and keep the old file as ${backup}` : ''}`);
    else info(`✓ wrote ${output.file} (${size})${backup ? `, the old file is ${backup}` : ''}`);
  }
}

/** Writes the file that -o (or prismora.json) names, or prints the content when there is none. */
export function writeOrPrint(content: string, file: string | undefined, opts: Omit<Output, 'file' | 'content'> = {}) {
  if (!file) return out(content);
  writeFiles([{ file, content, option: '-o <file>', ...opts }]);
}
