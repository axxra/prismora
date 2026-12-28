/**
 * Every sample of code that a reader of the docs can copy: the `<Code>` blocks of the site's pages, the fences of the
 * READMEs and the `@example` of each helper, cut into what is a script and what is markup. `tools/check-samples.ts`
 * compiles the scripts and validates the markup, and apps/site/test/docs-samples.test.ts looks at what stands beside them.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import ts from 'typescript';
import { scriptTags } from './script-tags';

const ROOT = join(import.meta.dir, '..');
export interface Sample {
  /** The file and line of the sample. */
  where: string;
  file: string;
  code: string;
  /** The language that the sample says it has. */
  lang?: string | undefined;
  /** The file of the reader's app that it is (`chat.js`). */
  name?: string | undefined;
}

const tree = (dir: string, type: RegExp) => readdirSync(join(ROOT, dir), { recursive: true, encoding: 'utf8' }).map((f) => `${dir}/${f.replaceAll('\\', '/')}`).filter((f) => type.test(f) && !/node_modules|\/dist\//.test(f)).sort();
const read = (file: string) => readFileSync(join(ROOT, file), 'utf8');
const lineAt = (source: string, index: number) => source.slice(0, index).split('\n').length;

/** The `<Code code={…}>` of a page: its text, or the constant of the page that holds it. One that is put together as the page runs is left out. */
export function pageSamples(file: string, source = read(file)): Sample[] {
  const page = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const constants = new Map<string, string>();
  const codes: { node: ts.Expression; lang: string | undefined; name: string | undefined }[] = [];
  const look = (node: ts.Node): void => {
    if (ts.isVariableDeclaration(node) && node.initializer && ts.isStringLiteralLike(node.initializer)) constants.set(node.name.getText(), node.initializer.text);
    if ((ts.isJsxSelfClosingElement(node) || ts.isJsxOpeningElement(node)) && node.tagName.getText() === 'Code') {
      const given = (name: string) => {
        const value = node.attributes.properties.flatMap((p) => (ts.isJsxAttribute(p) && p.name.getText() === name ? [p.initializer] : []))[0];
        return value && ts.isJsxExpression(value) ? value.expression : value;
      };
      const code = given('code');
      const text = (name: string) => { const value = given(name); return value && ts.isStringLiteralLike(value) ? value.text : undefined; };
      if (code && ts.isExpression(code)) codes.push({ node: code, lang: text('lang'), name: text('file') });
    }
    ts.forEachChild(node, look);
  };
  look(page);
  return codes.flatMap(({ node, lang, name }) => {
    const code = ts.isStringLiteralLike(node) ? node.text : ts.isIdentifier(node) ? constants.get(node.text) : undefined;
    return code === undefined ? [] : [{ where: `${file}:${lineAt(source, node.getStart())}`, file, code, lang, name }];
  });
}

/** The fences of a Markdown file. */
const fences = (file: string): Sample[] => { const source = read(file); return [...source.matchAll(/^```(\w*)[^\n]*\n([\s\S]*?)^```/gm)].map((m) => ({ where: `${file}:${lineAt(source, m.index)}`, file, code: m[2] ?? '', lang: m[1] || undefined })); };

/** The `@example` of a module or of what it exports. */
const examples = (file: string): Sample[] => {
  const source = read(file);
  // Its own names are what the example is about: taken from the module, on the first line of the sample.
  const names = [...source.matchAll(/^export (?:async )?(?:function|const) (\w+)/gm)].map(([, name]) => name);
  const own = names.length ? `import { ${names.join(', ')} } from '${join(ROOT, file).replace(/\.ts$/, '')}'; ` : '';
  return [...source.matchAll(/^\s*(?:\/\*)?\*\s*@example\s+([\s\S]*?)(?=^\s*\*\s*@|\*\/)/gm)].map((m) => ({ where: `${file}:${lineAt(source, m.index)}`, file, code: `${own}${(m[1] ?? '').replace(/^\s*\* ?/gm, '')}` }));
};

/** The upgrade guide shows code of older versions. */
const OLD = /\/upgrading\//;

/** Every sample a reader can copy. */
export function samples(): Sample[] {
  return [
    ...tree('apps/site/src/routes', /\.tsx$/).filter((f) => !OLD.test(f)).flatMap((f) => pageSamples(f)),
    ...['README.md', 'docs/figma.md', ...tree('packages', /^packages\/[^/]+\/README\.md$/), ...tree('examples', /^examples\/[^/]+\/README\.md$/)].flatMap(fences),
    ...tree('packages', /^packages\/[^/]+\/src\/(?!components\/|patterns\/|(?:react|vue|solid|svelte|angular)\/).*\.ts$/).flatMap(examples),
  ];
}

/** The parts of a sample. A script keeps its line numbers: what is no script is an empty line in it. */
export interface Parts { script: string; markup: string[] }

const SHELL = /^\s*(?:\$ |#|(?:bun|bunx|npm|npx|pnpm|yarn|git|cd|curl|claude|prismora)\b)/;
const CSS = /^\s*(?:@(?:import|layer|media|theme|supports|property|font-face|keyframes)\b|(?:[.:#[*]|[a-z][\w-]*\s*(?:[,.:[{]))[^;=]*\{|--[\w-]+\s*:)/;
const depthOf = (text: string) => { const bare = text.replace(/\/\/.*$|(["'`])(?:\\.|(?!\1).)*\1/gm, ''); return (bare.match(/[{([]/g)?.length ?? 0) - (bare.match(/[})\]]/g)?.length ?? 0); };

/** Languages that are neither. */
const OTHER = new Set(['shell', 'sh', 'bash', 'text', 'txt', 'css', 'json', 'toml', 'yaml', 'md']);
/** What a statement has, and what a command prints has not. */
const STATEMENT = /^\s*(?:import|export|const|let|await|type|interface|function|return)\b|=>|[\w$)\]]\(.*\)|[\w$.]+ = /m;

/** Whether a line is a comment and nothing else. */
const isComment = (line: string) => line.startsWith('//') || (line.startsWith('/*') && line.endsWith('*/')) || (line.startsWith('<!--') && line.endsWith('-->'));

/** A sample as its script and its markup: a block (up to an empty line) is what its first line is, unless the script before it is still open. */
export function partsOf({ code, lang }: Pick<Sample, 'code' | 'lang'>): Parts {
  if (lang && OTHER.has(lang)) return { script: '', markup: [] };
  const markup: string[] = [];
  const script: string[] = [];
  // The scripts of a page or of a component; the rest of it is markup.
  if (/<script\b/.test(code) && /^\s*(?:<|---)/.test(code)) {
    const scripts: string[] = [];
    const page = code.replace(/^---\n([\s\S]*?)\n---/, (_, inner: string) => { scripts.push(inner); return ''; });
    let rest = '';
    let from = 0;
    for (const tag of scriptTags(page)) {
      if (/\b(?:src|application\/json)/.test(tag.attributes)) continue;
      scripts.push(page.slice(tag.start, tag.end));
      rest += page.slice(from, tag.from);
      from = tag.to;
    }
    rest += page.slice(from);
    return { script: scripts.join('\n'), markup: [rest] };
  }
  let open = 0;
  for (const block of code.split(/(\n\s*\n)/)) {
    const first = block.split('\n').find((line) => line.trim() && !isComment(line.trim())) ?? '';
    const isScript = open > 0 || !(/^\s*</.test(first) || SHELL.test(first) || CSS.test(first));
    if (isScript) {
      // Markup right under a script, without an empty line between them.
      const lines = block.split('\n');
      const cut = open > 0 || depthOf(block) !== 0 ? -1 : lines.findIndex((line, i) => /^<[a-zA-Z!]/.test(line) && !/[=(,?:&|]\s*$/.test(lines[i - 1] ?? ''));
      const own = cut < 0 ? lines : lines.slice(0, cut);
      if (cut >= 0) markup.push(lines.slice(cut).join('\n'));
      script.push([...own, ...(cut < 0 ? [] : lines.slice(cut).map(() => ''))].join('\n'));
      open = Math.max(0, open + depthOf(own.join('\n')));
    } else {
      if (/^\s*</.test(first)) markup.push(block);
      script.push(block.replace(/[^\n]/g, ''));
    }
  }
  const text = script.join('');
  // The answers of a command ("✔ Surface style Glass").
  return { script: STATEMENT.test(text) && !/^\s*[✔✓?] /m.test(text) ? text : '', markup };
}
