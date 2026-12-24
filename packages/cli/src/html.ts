/** Render the HTML starter's generated modules for the browser or its bundler. */
import { existsSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import type { IconData } from '@prismora/icons';
import * as icons from './template-icons';

/** An import relative to the output file, including on Windows. */
export function rel(fromFile: string, toFile: string): string {
  const path = relative(dirname(resolve(fromFile)), resolve(toFile)).replaceAll('\\', '/');
  return path.startsWith('.') ? path : `./${path}`;
}

/** A page without its comments. A `<!--` that nothing closes stays: in a script it is a text. */
export function withoutHtmlComments(html: string): string {
  let out = '';
  let at = 0;
  for (let start = html.indexOf('<!--'); start >= 0; start = html.indexOf('<!--', at)) {
    const end = html.indexOf('-->', start + 4);
    if (end < 0) break;
    out += html.slice(at, start);
    at = end + 3;
  }
  return out + html.slice(at);
}

/** `<html …>` as a page of the project has it, so that a new page has its language, colour mode and phone layout too. */
export const htmlTag = (page: string | undefined): string =>
  (page && existsSync(page) ? readFileSync(page, 'utf8').match(/<html\b[^>{]*>/i)?.[0] : undefined) ?? '<html lang="en">';

/** Reuse the entry's head. Keep the application entry script on its own page. */
export function htmlEntry(file: string) {
  const index = ['index.html', 'public/index.html'].find(path => existsSync(path));
  const source = index && readFileSync(index, 'utf8').match(/<head\b[^>]*>[\s\S]*?<\/head>/i)?.[0];
  const head = index && source
    ? source
      .replace(/\s*<script type="module" src="\/?src\/[^"]*"><\/script>/gi, '')
      .replace(/(<(?:link|script)\b[^>]*?\b(?:href|src)=["'])(\.\.?\/[^"']+)/gi,
        (_, prefix: string, path: string) => prefix + rel(file, join(dirname(index), path)))
    : `<head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1" />\n    <title></title>\n  </head>`;
  return { file, tag: htmlTag(index), head, standalone: /<script\b[^>]*\bsrc=["'][^"']*\/prismora\.standalone\.js["']/i.test(head) };
}

type Entry = ReturnType<typeof htmlEntry>;

const shapes: Readonly<Record<string, IconData>> = icons;

/** Use the original export when a template aliases an icon to avoid a data property of the same name. */
function inlineIcons(_: string, names: string) {
  const selected = names.split(', ').map(binding => {
    const name = binding.replace(/ as .*/, '');
    const icon = shapes[name];
    if (!icon) throw new Error(`Missing template icon ${name}`);
    return icon;
  });
  const data = JSON.stringify(selected).replaceAll('</', '<\\/');
  return `  globalThis.Prismora.registerIcons(${data});`;
}

/** The standalone script already registers every tag. Only rewrite imports emitted by our template generator. */
export function browserModule(code: string, file: string): string {
  const asset = (name: string) => rel(file, `node_modules/@prismora/${name}.js`);
  return code
    .replace(/^  import '@prismora\/elements\/[^']+';\n/gm, '')
    .replace(/^  import \{ registerIcons \} from '@prismora\/elements\/icon';\n/gm, '')
    .replace(/^  import \{ ([^'\n]+) \} from '@prismora\/icons(?:\/brands)?';$/gm, inlineIcons)
    .replace(/^  registerIcons\(\[[^\n]*\]\);\n/gm, '')
    .replace(/^import \{ (toast|confirm) \} from '@prismora\/elements\/(?:toast|confirm)';$/gm, 'const { $1 } = globalThis.Prismora;')
    .replace(/ from '@prismora\/elements\/utils\/([\w-]+)';$/gm,
      (_, name: string) => ` from '${asset('elements/dist/utils/' + name)}';`)
    .replace(/ from '(\.\.?\/(?:[^'\n]+\/)?(?:behavior|data))';$/gm, " from '$1.js';");
}

/** Generated themes provide their own palette and surfaces for the complete set of plain classes. */
export function pageStyles(theme: string | undefined): string[] {
  return theme
    ? ["import '@prismora/elements/css/core.css';", `import '${theme}';`]
    : ["import '@prismora/elements/css';"];
}

/** Only the generated script is transformed. User markup and the template's sample content are left alone. */
export function htmlDocument(entry: Entry, title: string, code: string, css?: string): string {
  const { file, tag, standalone } = entry;
  const head = entry.head.replace(/<title>[\s\S]*?<\/title>/i, `<title>${title}</title>`);
  const theme = css && !head.includes(basename(css)) ? rel(file, css) : undefined;
  const body = code.replace(/^<script type="module">\n([\s\S]*?)<\/script>/, (_, script: string) => {
    const imports = pageStyles(theme).map(line => `  ${line}\n`).join('');
    const source = standalone ? browserModule(script, file) : script.replace("  import '@prismora/elements/css';\n", imports);
    return `<script type="module">\n${source}</script>`;
  });
  return `<!doctype html>\n${tag}\n  ${head}\n  <body>\n${body}\n  </body>\n</html>\n`;
}
