/** The files of a project that its author writes, read as text: nothing is imported or run. */
import { readFileSync, readdirSync } from 'node:fs';
import { posix } from 'node:path';
import { withoutComments } from '../../../tools/css-rules';
import { withoutHtmlComments } from './html';

const FILES = /\.(?:[cm]?[jt]sx?|vue|svelte|astro|html|css|scss|sass|less)$/;
/** The folders of a project that hold an app's own code. */
export const roots: ReadonlySet<string> = new Set(['src', 'app', 'pages', 'routes', 'components', 'views', 'lib']);
export const skip: ReadonlySet<string> = new Set(['node_modules', 'vendor', 'build', 'dist', 'coverage', 'tests', '__tests__']);
const FOLDERS = new Set([...roots, 'layouts', 'styles', 'assets', 'public']);

/** The project's own files by name, below the usual folders and beside its package.json. */
export function* sources(dir = '.'): Generator<string> {
  for (const entry of readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1))) {
    if (entry.name.startsWith('.') || skip.has(entry.name)) continue;
    const file = posix.join(dir, entry.name);
    if (entry.isDirectory() && (dir !== '.' || FOLDERS.has(entry.name))) yield* sources(file);
    else if (entry.isFile() && (FILES.test(file) || file === 'angular.json') && !/\.(?:test|spec|d)\.[^.]+$/.test(file)) yield file;
  }
}

/** A text without what loads nothing: its comments (an Angular page names its sheets in one) and its type imports. */
export const codeOf = (text: string) => withoutHtmlComments(withoutComments(text).replace(/^\s*\/\/.*$/gm, ''))
  .replace(/\bimport\s+type\b[^;'"]*from\s*['"][^'"]*['"]/g, '').replaceAll('\\"', '"');
/** The code of a file. */
export const codeIn = (file: string) => codeOf(readFileSync(file, 'utf8'));
