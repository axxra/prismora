/**
 * How `prismora init` puts Prismora into the files of each framework: the style imports, the no-flash script in <head>,
 * the elements and the few settings a framework needs for custom elements. Each edit only adds to the text that is there.
 */
import { withoutComments } from '../../../tools/css-rules';
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join, posix } from 'node:path';
import { noFlashScript } from '@prismora/elements/theme';
import { isRecord } from '@prismora/elements/utils/validate';
import type { Changes } from './changes';
import { indentOf } from './files';
import { STYLES_LIMIT, fyrqoLimit, fyrqoSetup } from './fyrqo';
import { rel, withoutHtmlComments } from './html';
import { SHEET_CLASSES } from '../../elements/src/sheet-classes';
import type { InitOptions, Kind, Project } from './init';
import { codeOf } from './sources';

const first = (cwd: string, files: string[]) => files.find((f) => existsSync(join(cwd, f)));

export function nuxtBase(cwd: string) {
  return existsSync(join(cwd, 'app/app.vue')) || existsSync(join(cwd, 'app/pages')) ? 'app' : '.';
}
export function nextAppDir(cwd: string) {
  return first(cwd, ['src/app', 'app']);
}
/**
 * The layouts that write a Next.js document: the root layout, or those a folder or two down (`[locale]/layout.tsx`,
 * `(shop)/layout.tsx`) when the root has none or it writes no <html>.
 */
function nextLayouts(cwd: string, dir: string): string[] {
  const own = first(cwd, ['tsx', 'jsx', 'js'].map((ext) => `${dir}/layout.${ext}`));
  if (own && /<html\b/.test(readFileSync(join(cwd, own), 'utf8'))) return [own];
  const below = readdirSync(join(cwd, dir), { withFileTypes: true }).filter((entry) => entry.isDirectory() && /^[([]/.test(entry.name))
    .flatMap((entry) => nextLayouts(cwd, `${dir}/${entry.name}`)).sort();
  return below.length || !own ? below : [own];
}
/** The module that index.html starts: the entry of a Vite app, whatever it is called. A classic script takes no imports. */
function pageEntry(cwd: string): string | undefined {
  const html = first(cwd, ['index.html']);
  const tags = html && withoutHtmlComments(readFileSync(join(cwd, html), 'utf8')).match(/<script\b[^>]*\btype=["']?module\b[^>]*>/gi);
  return (tags || []).map((tag) => /\bsrc=["'](?:\.?\/)?([^"':]+\.[cm]?[jt]sx?)["']/.exec(tag)?.[1]).find((src) => src && existsSync(join(cwd, src)));
}
/** Pages Router folder, when the project has no app/ folder. */
export function nextPagesDir(cwd: string) {
  return nextAppDir(cwd) ? undefined : first(cwd, ['src/pages', 'pages']);
}

/** A plain-HTML project built by a bundler (Vite vanilla, Parcel): wired through its entry module, not the standalone build. */
export const hasBundler = (p: Project) => ['vite', 'parcel'].some((d) => d in p.deps);

export const MARK = '@prismora/elements/css';

/** The global stylesheet of an Angular project. */
export const angularStyles = (cwd: string) => first(cwd, ['src/styles.css', 'src/styles.scss', 'src/styles.sass', 'src/styles.less']);

/**
 * A stylesheet with more imports, each below Prismora's own that come before it in the cascade, else below the `@use`
 * and `@forward` rules, which Sass wants first.
 */
export function addStyleImports(file: string, css: string, paths: readonly string[]): string {
  const sass = file.endsWith('.sass');
  const order = Object.keys(SHEET_CLASSES);
  const rank = (rule: string) => order.indexOf(/\/css\/components\/([\w-]+)/.exec(rule)?.[1] ?? '');
  return paths.reduce((src, path) => {
    const rules = [...withoutComments(src, true).matchAll(sass ? /^@(?:import|use|forward)\b.*$/gm : /^@(?:import|use|forward)\b[^;]*;/gm)];
      const own = rules.filter(([rule]) => /^@import\b.*(?:@prismora\/|\/prismora\.layers\.css)/s.test(rule) && rank(rule) <= rank(path)).at(-1);
    const at = own ?? rules.filter(([rule]) => !rule.startsWith('@import')).at(-1);
    const end = at ? at.index + at[0].length : 0;
    return `${src.slice(0, end)}${at ? '\n' : ''}@import '${path}'${sass ? '' : ';'}${own ? '' : '\n'}${src.slice(end)}`;
  }, css);
}
// Only a plain, unconditional default token import can be replaced by a
// generated palette. Preserve comments, media conditions and all app rules.
function withoutDefaultTokens(css: string) {
  const visible = withoutComments(css, true);
  return css.replace(/^[ \t]*@import\s+(?:url\(\s*(['"])@prismora\/elements\/css\/theme\.css\1\s*\)|(['"])@prismora\/elements\/css\/theme\.css\2)\s*;[ \t]*(?:\r?\n|$)/gm,
    (line, _url, _quote, offset: number) => visible.slice(offset, offset + line.length) === line ? '' : line);
}

export function fyrqoPaths(p: Project) {
  const config = join(p.cwd, 'fyrqo.config.ts');
  return fyrqoSetup(lstatSync(config, { throwIfNoEntry: false })?.isFile() ? readFileSync(config, 'utf8') : 'export default {}', '');
}

/** Recognise the standalone palette without loading the project's configuration. */
export function usesDefaultTokens(p: Project, kind: Kind): boolean {
  const files = kind === 'fyrqo' ? [fyrqoPaths(p).appCss] : ['src/app.css', 'src/styles.css', 'src/index.css', 'app.css'];
  return files.some((file) => {
    if (!file) return false;
    const path = join(p.cwd, file);
    if (!lstatSync(path, { throwIfNoEntry: false })?.isFile()) return false;
    const css = readFileSync(path, 'utf8');
    return withoutDefaultTokens(css) !== css;
  });
}

/**
 * A file that loads Prismora's CSS already: by its import path, or by the package name it had before 0.7 (@prismora/css).
 * The sheets that a page adds for its own classes (one component's, the utilities) are not the styles of an app.
 */
export const wired = (text: string) => /@prismora\/(?:elements(?:@[\w.-]+)?\/)?css\b(?!\/(?:dist\/)?(?:components\/|utilities\b))/.test(text);
/** A file that imports elements already (not only the CSS or the theme, which are subpaths of the same package). */
const loadsElements = (text: string) => /@prismora\/elements(?!\/(?:css|theme|tokens|color|motion)\b)/.test(text);
/** The base styles: the sheet of one component is not enough for a page. */
const BASE = String.raw`@prismora\/(?:elements(?:@[\w.-]+)?\/)?css(?:\/dist)?(?:\/(?:core|prismora|foundation(?:-core)?|base(?:-classes)?)\.css)?["')?]`;
/** What shows that a step of the setup is done, in whatever file of the app. */
const DONE = {
  styles: new RegExp(BASE),
  script: /\bnoFlashScript\b|\bdata-prismora\b/,
  tags: /\bisCustomElement\b/,
  elements: /@prismora\/elements(?:\/dist\/prismora\.standalone\.js|\/(?!css|theme|tokens|color|motion)[\w-]+)?["')?]/,
} as const;
type Step = keyof typeof DONE;

const NOFLASH_HTML = `<script data-prismora>${noFlashScript}</script>`;
const NOFLASH_IMPORT = `import { noFlashScript } from '@prismora/elements/theme';`;
const NOFLASH_REACT = '<script dangerouslySetInnerHTML={{ __html: noFlashScript }} />';

type Look = Pick<InitOptions, 'mode' | 'mobile'>;
/** Attributes for <html>: forced mode and the native phone layout. */
export const htmlAttrs = (o: Look) => [o.mode !== 'system' ? `data-mode="${o.mode}"` : '', o.mobile === 'native' ? 'mobile' : ''].filter(Boolean);
/** The same as the fields of an object. */
const attrFields = (o: Look) => htmlAttrs(o).map((a) => (a === 'mobile' ? `mobile: ''` : `'data-mode': '${o.mode}'`));
/** The script of a Fyrqo app, whose config has no attributes for <html>: the script sets them first. */
export const fyrqoScript = (o: Look) => {
  const attrs = htmlAttrs(o).map((a) => `document.documentElement.setAttribute(${a === 'mobile' ? `'mobile',''` : `'data-mode','${o.mode}'`});`).join('');
  return `<script id="pm-no-flash" data-prismora>${attrs}\${noFlashScript}</script>`;
};
/** The start of the attributes that Qwik's server entry gives <html>. */
export const qwikAttrs = (o: Look) => `containerAttributes: {${attrFields(o).map((field) => ` ${field},`).join('')}`;
/** The `app` option of a Nuxt config. */
export const nuxtHead = (o: Look) => `app: { head: { ${attrFields(o).length ? `htmlAttrs: { ${attrFields(o).join(', ')} }, ` : ''}script: [{ innerHTML: noFlashScript, tagPosition: 'head' }] } }`;

/** The sheet of the web fonts of a pairing. */
export const pairing = (font: string) => `@prismora/fonts/pairing-${font}.css`;
/** The theme CSS as a file of the app names it. A Nuxt config counts from the source folder. */
export const themePath = (file: string, css: string) => (/^nuxt\.config\.\w+$/.test(file) ? `~/${posix.relative(nuxtBase('.'), css)}` : rel(file, css));

/** The sheet that says in which order Tailwind and Prismora layer. It has to come before the first sheet of either. */
const LAYERS = 'prismora.layers.css';
const LAYER_ORDER = '@layer theme, base, pm, components, utilities;\n';
const LAYERS_WHY = 'Tailwind reset, Prismora and utility layer order';
export const layersBeside = (css: string) => css.replace(/[^/]+$/, LAYERS);

/**
 * Whether a file names the layer order before it loads a sheet of Tailwind or Prismora. A sheet of the app is read
 * where it is imported. Undefined when the file loads neither.
 */
function layered(file: string, read: (file: string) => string, seen = new Set<string>()): boolean | undefined {
  if (seen.has(file)) return undefined;
  seen.add(file);
  for (const [, order, path = ''] of codeOf(read(file)).matchAll(/@layer\s+([^;{}]+);|["']([^"'\n]+)["']/g)) {
    if (order ? /\bpm\b/.test(order) : path.endsWith(LAYERS)) return true;
    if (/^tailwindcss(?:\/|$)|@prismora\/(?:elements(?:@[\w.-]+)?\/)?css\b/.test(path)) return false;
    if (!/\.(?:css|scss|sass|less)$/.test(path)) continue;
    const places = path.startsWith('.') ? [posix.join(posix.dirname(file), path)] : ['src', 'app', '.'].map((dir) => posix.join(dir, path.replace(/^[~@]?\//, '')));
    for (const place of places) {
      const inner = layered(place, read, seen);
      if (inner !== undefined) return inner;
    }
  }
  return undefined;
}

/**
 * Prepend import lines to a JS/TS module, below what only counts above the first statement: 'use client', also under a
 * comment, `/// <reference>`, `// @ts-nocheck`, `/** @jsxImportSource *\/`.
 */
function addImports(src: string, lines: string[]) {
  const todo = lines.filter((l) => !src.includes(l));
  if (!todo.length) return src;
  let at = 0;
  for (const { 0: token, index } of src.matchAll(/\s+|#!.*|\/\/.*|\/\*[\s\S]*?\*\/|(["'])use \w+\1;?/gy)) {
    if (/^(?:#!|["']|\/\/\/|\/[/*]+\s*@(?:ts-(?:no)?check|jsx|refresh|flow))/.test(token)) at = src.indexOf('\n', index + token.length) + 1;
  }
  // A blank line below them stays below them.
  if (at) at += /^\s*\n/.exec(src.slice(at))?.[0].length ?? 0;
  return `${src.slice(0, at)}${todo.join('\n')}\n${src.slice(at)}`;
}

/** Add lines to the instance <script> of a .svelte file (creating it if needed). */
function addSvelteImports(src: string, lines: string[]) {
  const todo = lines.filter((l) => !src.includes(l));
  if (!todo.length) return src;
  const re = /<script(?![^>]*\b(context=["']module["']|module\b))[^>]*>\n?/;
  const m = src.match(re);
  if (!m) return `<script>\n${todo.map((l) => `  ${l}`).join('\n')}\n</script>\n\n${src}`;
  const at = (m.index ?? 0) + m[0].length;
  return `${src.slice(0, at)}${todo.map((l) => `  ${l}`).join('\n')}\n${src.slice(at)}`;
}

/** The start tag of an element, also one with `>` in an attribute: `className={fonts.map((f) => f.variable).join(' ')}`. */
export const startTag = (name: string) => new RegExp(`<${name}(?=[\\s>])(?:[^>{"']|"[^"]*"|'[^']*'|\\{(?:[^{}]|\\{(?:[^{}]|\\{[^{}]*\\})*\\})*\\})*>`, 'i');
/** A document with these attributes on <html>, beside those it has. */
const withAttrs = (src: string, attrs: readonly string[], html = 'html') => src.replace(startTag(html), (tag) => {
  const names = tag.replace(/"[^"]*"|'[^']*'/g, '');
  const add = attrs.filter((attr) => !new RegExp(`\\s${attr.split('=')[0]}(?=[\\s=>])`).test(names));
  return `${tag.slice(0, -1)}${add.map((attr) => ` ${attr}`).join('')}>`;
});

/** Insert the no-flash script and <html> attributes into an HTML document (index.html, app.html). */
function patchHtml(src: string, o: Look, extraHead: string[] = []) {
  let out = src;
  // A page need not write <html> and <head>.
  if (!/<html[\s>]/i.test(src)) {
    const doctype = /<!doctype[^>]*>\s*/i.exec(src);
    const at = doctype ? doctype.index + doctype[0].length : 0;
    out = `${src.slice(0, at)}<html>\n${src.slice(at)}`;
  }
  const head = [...(out.includes('data-prismora') ? [] : [NOFLASH_HTML]), ...extraHead.filter((l) => !out.includes(l))];
  if (head.length) {
    // After <meta charset> when there is one (it must stay within the first 1024 bytes), else right after <head>.
    const anchor = [/<meta\s+charset=[^>]*>/i, startTag('head'), startTag('html')].find((start) => start.test(out)) ?? /^/;
    out = out.replace(anchor, (h) => `${h}\n    ${head.join('\n    ')}`);
  }
  return withAttrs(out, htmlAttrs(o));
}

/** A file with these sheets right below the base styles that it loads, in the same form. Undefined where they are loaded another way: in a list, `layer(base)`. */
function belowBase(text: string, paths: readonly string[]): string | undefined {
  const loads = new RegExp(`^([ \\t]*)(?:(@?import\\s+["'])[^"'\\n]*${BASE}(;?)[ \\t]*(?:\\/[/*].*)?$|<link\\b[^>]*${BASE}[^>]*>)`, 'gm');
  for (const { 0: line, 1: indent = '', 2: start, 3: end = '', index } of text.matchAll(loads)) {
    const added = paths.map((path) => `\n${indent}${start ? start + path + start.at(-1) + end : `<link rel="stylesheet" href="${path}">`}`);
    const next = text.slice(0, index) + line + added.join('') + text.slice(index + line.length);
    // Not in a comment.
    if (paths.every((path) => codeOf(next).includes(path))) return next;
  }
  return undefined;
}

export const escaped = (text: string) => text.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&');
/** The import of a sheet above the other sheets of a file. One that stands further down moves up. */
function importFirst(file: string, text: string, path: string): string {
  const src = text.replace(new RegExp(/^nuxt\./.test(file) ? `'${escaped(path)}', |, '${escaped(path)}'` : `^.*["']${escaped(path)}["'].*\\n`, 'm'), '');
  if (file.endsWith('.svelte')) return addSvelteImports(src, [`import '${path}';`]);
  if (file.endsWith('.html')) return src.replace(/^([ \t]*)<link\b[^>]*\bstylesheet\b/m, (all, indent: string) => `${indent}<link rel="stylesheet" href="${path}">\n${all}`);
  if (file.endsWith('.astro')) return src.replace(/^---\n/, `---\nimport '${path}';\n`);
  if (/^nuxt\.config\.\w+$/.test(file)) return src.replace(/(\bcss\s*:\s*\[)/, `$1'${path}', `);
  if (/\.(?:css|scss|sass|less)$/.test(file)) return src.replace(/^@import\b/m, `@import '${path}'${file.endsWith('.sass') ? '' : ';'}\n@import`);
  return addImports(src, [`import '${path}';`]);
}

/**
 * A JSX document (Next root layout, React Router root, TanStack root): the no-flash script first in <head>, and
 * suppressHydrationWarning plus the init attributes on <html> (the script sets attributes before hydration).
 * `head`/`html` name the components (<Head>/<Html> in Next's _document); `script` is the script element to insert.
 * Undefined when the module writes neither a <head> nor a <body>: another one writes the document.
 */
function patchJsxDocument(src: string, o: Look, opts: { head?: string; html?: string; script?: string } = {}): string | undefined {
  const head = opts.head ?? 'head';
  const html = opts.html ?? 'html';
  const tag = opts.script ?? NOFLASH_REACT;
  let out = src;
  if (!out.includes('__html: noFlashScript') && !out.includes('{noFlashScript}')) {
    // Tags that start a line or follow another one (so a `<head>` mentioned in a comment is not matched).
    const selfClosing = new RegExp(`(?<=^|>)([ \\t]*)<${head}\\s*/>`, 'm');
    const open = new RegExp(`(?<=^|>)([ \\t]*)<${head}(\\s[^>]*)?>`, 'm');
    if (selfClosing.test(out)) out = out.replace(selfClosing, (_, ws: string) => `${ws}<${head}>\n${ws}  ${tag}\n${ws}</${head}>`);
    else if (open.test(out)) out = out.replace(open, (h, ws: string) => `${h}\n${ws}  ${tag}`);
    else if (/<body/.test(out)) out = out.replace(/(\n?)(\s*)<body/, (_, nl: string, ws: string) => `${nl}${ws}<${head}>${tag}</${head}>${nl}${ws}<body`);
    else return undefined;
  }
  return withAttrs(out, ['suppressHydrationWarning', ...htmlAttrs(o).map((a) => (a === 'mobile' ? 'mobile=""' : a))], html);
}

/** The sheets that init loads: the base of a generated theme, or the whole one with the default theme. */
export const SHEETS = {
  generated: { foundation: 'foundation-core.css', full: 'core.css' },
  default: { foundation: 'foundation.css', full: 'prismora.css' },
} as const;
type Sheets = (typeof SHEETS)[keyof typeof SHEETS];

/**
 * Collects what is left to do in the app's files, as edits or as steps for a person. Returns the files it looked at:
 * the ones that an earlier init wrote into.
 */
export function wire(p: Project, o: InitOptions, { read, edit, create, manual, todo, app }: Omit<Changes, 'list'>, sheets: Sheets): string[] {
  const ext = p.ts ? 'ts' : 'js';
  const seen = new Set<string>();
  /** Files that the app loads after the order of the layers. */
  const ordered = new Set<string>();
  const text = (f: string) => { seen.add(f); return read(f); };
  const write = (f: string, content: string, summary: string) => { seen.add(f); create(f, content, summary); };
  const found = (step: Step) => [...app().values()].some((code) => DONE[step].test(code));
  /** Steps in a file that init does not find, unless the app has them somewhere else. */
  const missing = (steps: readonly Step[], summary: string, code?: string | string[]) => {
    if (!steps.every(found)) todo(summary, Array.isArray(code) ? code.join('\n') : code);
  };
  /** Whether a file, or else the rest of the app, loads the styles. */
  const styled = (f: string) => wired(text(f)) || found('styles');

  // The layer order comes first, before either sheet declares its first layer.
  const tailwind = 'tailwindcss' in p.deps;
  const stylesheets = (theme: string) => [
    ...(tailwind ? [layersBeside(theme)] : []),
    `${MARK}/${sheets.foundation}`,
    ...(o.font !== 'system' ? [pairing(o.font)] : []),
    theme,
  ];
  const cssImports = (fromFile: string) => stylesheets(rel(fromFile, o.css)).map((file) => `import '${file}';`);
  const viteHtml = (f = first(p.cwd, ['index.html'])) => {
    const next = f ? patchHtml(text(f), o) : '';
    if (f && next.includes('data-prismora')) edit(f, next, 'no-flash theme script in <head>');
    else missing(['script'], 'Inline noFlashScript from @prismora/elements/theme at the top of <head> to avoid a flash of the wrong theme.');
  };
  const entry = (candidates: [string, ...string[]], extra: string[] = []) => {
    const f = pageEntry(p.cwd) ?? first(p.cwd, candidates);
    const [main] = candidates;
    if (!f) missing(['styles'], `Import the styles in your entry file (${main}):`, [...cssImports(main), ...extra]);
    else if (!styled(f)) edit(f, addImports(text(f), [...cssImports(f), ...extra]), 'Prismora styles');
  };
  /** A module that renders the document, with these imports and the no-flash script. Without a <head> in it, the script is a step for a person. */
  const scripted = (f: string, src: string, imports: string[], opts?: Parameters<typeof patchJsxDocument>[2]) => {
    const next = patchJsxDocument(addImports(src, [...imports, NOFLASH_IMPORT]), o, opts);
    if (next === undefined) todo(`Inline noFlashScript first in the <head> of your document (${f} writes none):`, `${NOFLASH_IMPORT}\n${opts?.script ?? NOFLASH_REACT}`);
    return next ?? addImports(src, imports);
  };
  /** The styles and the no-flash script in the module that renders the document. `shared`: there are several of them, each with its own. */
  const jsxDocument = (f: string, where: string, shared = false) => {
    const src = text(f);
    const styles = wired(src) || (!shared && found('styles')) ? [] : cssImports(f);
    const script = !(DONE.script.test(src) || (!shared && found('script')));
    const what = [...(styles.length ? ['Prismora styles'] : []), ...(script ? ['no-flash script'] : [])].join(' and ');
    if (what) edit(f, script ? scripted(f, src, styles) : addImports(src, styles), `${what} in ${where}`);
  };
  const modules = (name: string): [string, ...string[]] => [`src/${name}.tsx`, `src/${name}.ts`, `src/${name}.jsx`, `src/${name}.js`];
  const viteEntries = (name: string, ...more: string[]): [string, ...string[]] => [...modules(name), ...more.flatMap(modules)];

  switch (o.kind) {
    case 'react':
      entry(viteEntries('main', 'index'));
      viteHtml();
      break;
    case 'solid':
      entry(viteEntries('index', 'main'), [`import '@prismora/elements/define';`]);
      viteHtml();
      manual('Solid uses the elements directly (<pm-button>). For smaller bundles, replace @prismora/elements/define with one import per element, e.g. @prismora/elements/button.');
      break;
    case 'svelte':
      entry(viteEntries('main'));
      viteHtml();
      break;
    case 'vue': {
      entry(viteEntries('main'));
      viteHtml();
      const cfg = first(p.cwd, ['vite.config.ts', 'vite.config.mts', 'vite.config.js', 'vite.config.mjs']);
      const iso = `vue({ template: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } } })`;
      if (cfg && text(cfg).includes('vue()')) edit(cfg, text(cfg).replace('vue()', iso), 'treat <pm-*> as custom elements');
      else missing(['tags'], 'Tell Vue that <pm-*> tags are custom elements in your Vite config:', iso);
      break;
    }
    case 'next': {
      const dir = nextAppDir(p.cwd);
      const layouts = dir ? nextLayouts(p.cwd, dir) : [];
      const pages = nextPagesDir(p.cwd);
      if (layouts.length) {
        for (const layout of layouts) jsxDocument(layout, layouts.length > 1 ? 'a root layout' : 'the root layout', layouts.length > 1);
      } else if (pages) {
        // Pages Router: global CSS may only be imported in _app; the no-flash script goes in _document's <Head>.
        const main = first(p.cwd, ['tsx', 'jsx', 'js'].map((e) => `${pages}/_app.${e}`));
        if (!main) write(`${pages}/_app.${p.ts ? 'tsx' : 'jsx'}`, `${cssImports(`${pages}/_app.tsx`).join('\n')}\n${p.ts ? "import type { AppProps } from 'next/app';\n" : ''}\nexport default function App({ Component, pageProps }${p.ts ? ': AppProps' : ''}) {\n  return <Component {...pageProps} />;\n}\n`, 'Pages Router app with Prismora styles');
        else if (!styled(main)) edit(main, addImports(text(main), cssImports(main)), 'Prismora styles (Pages Router)');
        const names = { head: 'Head', html: 'Html' };
        const doc = first(p.cwd, ['tsx', 'jsx', 'js'].map((e) => `${pages}/_document.${e}`)) ?? `${pages}/_document.${p.ts ? 'tsx' : 'jsx'}`;
        const src = text(doc);
        if (!src) write(doc, scripted(doc, `import { Html, Head, Main, NextScript } from 'next/document';\n\nexport default function Document() {\n  return (\n    <Html lang="en">\n      <Head />\n      <body>\n        <Main />\n        <NextScript />\n      </body>\n    </Html>\n  );\n}\n`, [], names), 'document with the no-flash theme script');
        else if (!DONE.script.test(src)) edit(doc, scripted(doc, src, [], names), 'no-flash theme script in _document');
      } else {
        const layout = `${dir ?? (existsSync(join(p.cwd, 'src')) ? 'src/app' : 'app')}/layout.tsx`;
        missing(['styles', 'script'], `Import the styles in your root layout (${layout}) and inline noFlashScript in <head>:`, [...cssImports(layout), NOFLASH_IMPORT, NOFLASH_REACT]);
      }
      break;
    }
    case 'react-router': {
      // React Router 7 framework mode (and Remix): app/root.tsx renders the document in Layout.
      const root = first(p.cwd, ['app/root.tsx', 'app/root.jsx']);
      if (root) jsxDocument(root, 'the root layout');
      else missing(['styles', 'script'], 'Import the styles in app/root.tsx and inline noFlashScript first in <head>:', [...cssImports('app/root.tsx'), NOFLASH_IMPORT, NOFLASH_REACT]);
      break;
    }
    case 'tanstack-start': {
      const root = first(p.cwd, ['src/routes/__root.tsx', 'app/routes/__root.tsx']);
      if (root) jsxDocument(root, 'the root route');
      else missing(['styles', 'script'], 'Import the styles in src/routes/__root.tsx and inline noFlashScript first in <head>:', [...cssImports('src/routes/__root.tsx'), NOFLASH_IMPORT, NOFLASH_REACT]);
      break;
    }
    case 'solid-start': {
      entry(['src/app.tsx', 'src/app.jsx']);
      // Elements register in the browser only: import them from the client entry, not from shared code.
      const define = `import '@prismora/elements/define';`;
      const client = first(p.cwd, ['src/entry-client.tsx', 'src/entry-client.jsx']);
      if (!client) missing(['elements'], 'Register the elements in your client entry (src/entry-client.tsx):', define);
      else if (!loadsElements(text(client))) edit(client, addImports(text(client), [define]), 'register the elements in the browser');
      const script = '<script innerHTML={noFlashScript} />';
      const server = first(p.cwd, ['src/entry-server.tsx', 'src/entry-server.jsx']);
      if (!server) missing(['script'], 'Inline noFlashScript first in the <head> of your server entry (src/entry-server.tsx):', [NOFLASH_IMPORT, script]);
      else if (!DONE.script.test(text(server))) edit(server, scripted(server, text(server), [], { script }).replace(/ suppressHydrationWarning/, ''), 'no-flash theme script in <head>');
      manual('SolidStart: @prismora/elements/define registers every element; for smaller bundles import single elements (e.g. @prismora/elements/button) in entry-client.');
      break;
    }
    case 'qwik': {
      const root = first(p.cwd, ['src/root.tsx']);
      const core = '@qwik.dev/core' in p.deps ? '@qwik.dev/core' : '@builder.io/qwik';
      const script = '<script dangerouslySetInnerHTML={noFlashScript} />';
      const define = `useVisibleTask$(() => { import('@prismora/elements/define'); }, { strategy: 'document-ready' });`;
      if (!root) missing(['styles', 'script', 'elements'], 'Import the styles in src/root.tsx, inline noFlashScript in <head>, and register the elements in your root component:', [...cssImports('src/root.tsx'), NOFLASH_IMPORT, script, define]);
      else if (!styled(root)) {
        // Elements register in the browser once the document is ready.
        edit(root, scripted(root, text(root), [...cssImports(root), `import { useVisibleTask$ } from '${core}';`], { script }).replace(/ suppressHydrationWarning/, '')
          .replace(/export default component\$\(\(\) => \{\n/, (start) => `${start}  // Custom elements must register in the browser; this loads them once the document is ready.\n  // eslint-disable-next-line qwik/no-use-visible-task\n  ${define}\n`),
        'Prismora styles, no-flash script and elements');
      }
      // Qwik renders <html> itself: its attributes come from the server entry.
      const fields = attrFields(o);
      const server = text('src/entry.ssr.tsx');
      const start = qwikAttrs({ mode: 'system', mobile: 'web' });
      if (server.includes(start) && !fields.some((field) => server.includes(field))) edit('src/entry.ssr.tsx', server.replace(start, () => qwikAttrs(o)), 'colour mode and phone layout on <html>');
      else if (!fields.every((field) => server.includes(field))) todo('Qwik: add these to containerAttributes in src/entry.ssr.tsx:', fields.join(', '));
      break;
    }
    case 'preact':
      entry(viteEntries('main', 'index'));
      viteHtml();
      break;
    case 'lit':
      entry(viteEntries('main', 'index', 'my-element'), [`import '@prismora/elements/define';`]);
      viteHtml();
      manual('Lit: Prismora elements bring their own styles and read the theme tokens, so they work inside your components. Utility classes (pm-stack, pm-cluster) apply in the light DOM only.');
      break;
    case 'nuxt': {
      const cfg = first(p.cwd, ['nuxt.config.ts', 'nuxt.config.js', 'nuxt.config.mjs']);
      const block = [
        `  css: [${stylesheets(themePath(cfg ?? 'nuxt.config.ts', o.css)).map((file) => `'${file}'`).join(', ')}],`,
        `  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } },`,
        `  ${nuxtHead(o)},`,
      ].join('\n');
      const src = cfg ? text(cfg) : '';
      if (cfg && !styled(cfg) && /defineNuxtConfig\(\{/.test(src) && !/['"]?\b(css|vue|app)['"]?\s*[:},]|\.\.\./.test(src)) {
        edit(cfg, addImports(src, [NOFLASH_IMPORT]).replace(/defineNuxtConfig\(\{\n?/, (m) => `${m.endsWith('\n') ? m : `${m}\n`}${block}\n`), 'styles, custom elements and no-flash script');
      } else missing(['styles', 'tags', 'script'], `Merge into ${cfg ?? 'nuxt.config.ts'} (import { noFlashScript } from '@prismora/elements/theme'):`, block);
      break;
    }
    case 'sveltekit': {
      const layout = 'src/routes/+layout.svelte';
      const lines = cssImports(layout);
      if (!styled(layout)) {
        if (existsSync(join(p.cwd, layout))) edit(layout, addSvelteImports(text(layout), lines), 'Prismora styles');
        else write(layout, `<script${p.ts ? ' lang="ts"' : ''}>\n${lines.map((l) => `  ${l}`).join('\n')}\n\n  let { children } = $props();\n</script>\n\n{@render children()}\n`, 'root layout with Prismora styles');
      }
      viteHtml(first(p.cwd, ['src/app.html']));
      break;
    }
    case 'fyrqo': {
      // Styles in the root layout, the no-flash script in fyrqo.config.ts (app.head), the elements in the islands.
      if (p.hasPkg) {
        const raw = text('package.json');
        const pkg: unknown = JSON.parse(raw);
        const scripts = isRecord(pkg) ? pkg['scripts'] : undefined;
        let changed = false;
        for (const cmd of ['dev', 'build']) {
          if (!isRecord(scripts) || scripts[cmd] !== `fyrqo ${cmd}`) continue;
          scripts[cmd] = `prismora theme build && fyrqo ${cmd}`;
          changed = true;
        }
        if (changed) edit('package.json', JSON.stringify(pkg, null, indentOf(raw)) + '\n', 'build the theme before Fyrqo starts');
      }
      const script = fyrqoScript(o);
      const config = first(p.cwd, ['fyrqo.config.ts']);
      const src = config ? text(config) : '';
      const { layout, appCss, next } = fyrqoSetup(config ? src : 'export default {}', script);
      const globals = appCss && lstatSync(join(p.cwd, appCss), { throwIfNoEntry: false })?.isFile() ? appCss : undefined;
      const unstyled = !!layout && !styled(layout);
      if (!layout) missing(['styles'], 'Import the foundation and generated theme CSS in your root layout.', o.css);
      else if (unstyled) {
        const lines = cssImports(layout);
        // Fyrqo automatically includes app.css before the layout styles. Only
        // remove its token import when this plan actually wires a full theme.
        if (globals && globals !== o.css && sheets === SHEETS.generated) edit(globals, withoutDefaultTokens(text(globals)), 'replace the default tokens with the generated palette');
        if (existsSync(join(p.cwd, layout))) edit(layout, addImports(text(layout), lines), 'Prismora styles');
        else write(layout, `${lines.join('\n')}\nimport type { ParentProps } from 'fyrqo';\n\nexport default function Layout(props: ParentProps) {\n  return <>{props.children}</>;\n}\n`, 'root layout with Prismora styles');
      }
      // The order of the layers has to stand in app.css, which Fyrqo loads first.
      if (tailwind && globals && layered(globals, read) === false) edit(globals, `${LAYER_ORDER}${text(globals)}`, LAYERS_WHY);
      if (layout && globals && layered(globals, read)) ordered.add(layout);
      if (!config) {
        missing(['script'], 'Create fyrqo.config.ts with the no-flash script in app.head:', `${NOFLASH_IMPORT}\nimport { defineConfig } from 'fyrqo/config';\n\nexport default defineConfig({ budgets: { ${STYLES_LIMIT} }, app: { head: \`${script}\` } });`);
      } else if (!DONE.script.test(src)) {
        const seeded = next && /^#[a-f0-9]{6}$/i.test(o.seed)
          ? next.replace('<meta name="theme-color" content="#FF6A00">', `<meta name="theme-color" content="${o.seed}">`) : next;
        if (next && seeded) edit(config, addImports(seeded, [NOFLASH_IMPORT]),
          next.includes("'trusted-types': ['fyrqo', 'lit-html', 'prismora']") ? 'no-flash theme script and the Trusted Types policies of Lit and the text editors' : 'no-flash theme script in app.head');
        else missing(['script'], 'Add to fyrqo.config.ts, so the saved light/dark choice applies before first paint:', `${NOFLASH_IMPORT}\n// in defineConfig({ app: { … } }):\nhead: \`${script}\`,`);
      }
      const limited = config && unstyled ? fyrqoLimit(text(config)) : undefined;
      if (config && limited) edit(config, limited, 'room for the styles in budgets');
      manual("Register elements in the island that uses them: a component file that starts with 'use island' and imports e.g. '@prismora/elements/button'. Pages without islands stay at 0 KB of JavaScript.");
      break;
    }
    case 'astro': {
      // The layout that writes the document. Astro's minimal template has none: its one page holds <html> and <head>, so wire that page instead.
      const page = first(p.cwd, ['src/pages/index.astro']);
      const layouts = existsSync(join(p.cwd, 'src/layouts')) ? readdirSync(join(p.cwd, 'src/layouts')).filter((name) => name.endsWith('.astro')).map((name) => `src/layouts/${name}`).sort() : [];
      const layout = first(p.cwd, ['src/layouts/Layout.astro', 'src/layouts/BaseLayout.astro', 'src/layouts/Base.astro'])
        ?? [...layouts, ...(page ? [page] : [])].find((file) => /<head[\s>]/i.test(read(file)));
      const lines = [...cssImports(layout ?? 'src/layouts/Layout.astro'), NOFLASH_IMPORT];
      const script = '<script is:inline data-prismora set:html={noFlashScript}></script>';
      const headLines = [script, `<script>import '@prismora/elements/define';</script>`];
      if (!layout) missing(['styles', 'script', 'elements'], 'Add to your base layout (frontmatter, then <head>):', [...lines, '---', ...headLines]);
      else if (!styled(layout)) {
        const src = text(layout);
        const imports = `---\n${lines.join('\n')}\n`;
        const next = (/^---\n/.test(src) ? src.replace(/^---\n/, imports) : `${imports}---\n${src}`).replace(startTag('head'), (h) => `${h}\n    ${headLines.join('\n    ')}`);
        const placed = next.includes(script);
        if (!placed) todo(`Add to the <head> of your pages (${layout} writes none):`, headLines.join('\n'));
        edit(layout, placed ? withAttrs(next, htmlAttrs(o)) : next, placed ? 'Prismora styles, elements and no-flash script' : 'Prismora styles');
        if (layout === page) manual('Added to src/pages/index.astro (there is no layout yet). When you add pages, move these lines into a shared layout.');
      }
      manual('Astro registers every element via @prismora/elements/define; for smaller pages import single elements, e.g. @prismora/elements/button.');
      break;
    }
    case 'angular': {
      const styles = angularStyles(p.cwd);
      const imports = stylesheets(rel(styles ?? 'src/styles.css', o.css));
      if (!styles) missing(['styles'], 'Add to your global stylesheet:', imports.map((file) => `@import '${file}';`));
      else if (!styled(styles)) edit(styles, addStyleImports(styles, text(styles), imports), 'Prismora styles');
      const main = first(p.cwd, [`src/main.${ext}`, 'src/main.ts']);
      // Every element at once is larger than the 1 MB a new Angular project allows for its first bundle, so they
      // load in a chunk of their own, after the app starts.
      const lines = ['// Every Prismora element, in a chunk of its own. For the smallest app, replace this with one import per element', "// you use at the top of this file, e.g. import '@prismora/elements/button';", "void import('@prismora/elements/define');"];
      if (!main) missing(['elements'], 'Register the elements at the end of the file that starts your app:', lines);
      else if (!loadsElements(text(main)) && !found('elements')) edit(main, `${text(main).trimEnd()}\n\n${lines.join('\n')}\n`, 'register the elements (in their own chunk)');
      viteHtml(first(p.cwd, ['src/index.html']));
      manual('In standalone components add `schemas: [CUSTOM_ELEMENTS_SCHEMA]` (from @angular/core) and, for forms, `imports: [...PRISMORA_FORMS]` from @prismora/elements/angular.');
      break;
    }
    case 'html': {
      if (hasBundler(p) && (pageEntry(p.cwd) ?? first(p.cwd, viteEntries('main', 'index')))) {
        // One module graph: the elements, icons and theme share registries (the standalone build would duplicate them).
        entry(viteEntries('main', 'index'), [`import '@prismora/elements/define';`]);
        viteHtml();
        manual('@prismora/elements/define registers every element; for smaller bundles import single elements (e.g. @prismora/elements/button).');
        break;
      }
      const f = first(p.cwd, ['index.html', 'public/index.html']);
      const at = f ?? 'index.html';
      const nm = (path: string) => rel(at, posix.join(p.modules, 'node_modules', path));
      // Standalone HTML also supports every CSS class without JavaScript. Keep an existing link.
      const html = text(at);
      const head = [
        ...(wired(html) ? [] : [...(tailwind ? [`<link rel="stylesheet" href="${layersBeside(rel(at, o.css))}">`] : []), `<link rel="stylesheet" href="${nm(`${MARK}/dist/${sheets.full}`)}">`]),
        ...(DONE.styles.test(html) ? [] : [`<link rel="stylesheet" href="${rel(at, o.css)}">`]),
        ...(/prismora\.standalone\.js/.test(html) ? [] : [`<script type="module" src="${nm('@prismora/elements/dist/prismora.standalone.js')}"></script>`]),
      ];
      if (f) edit(f, patchHtml(html, o, head), 'styles, elements and no-flash script');
      else write(at, `<!doctype html>\n<html lang="en"${htmlAttrs(o).map((a) => ` ${a}`).join('')}>\n  <head>\n    <meta charset="utf-8">\n    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n    <title>App</title>\n    ${NOFLASH_HTML}\n    ${head.join('\n    ')}\n  </head>\n  <body>\n    <main class="pm-container pm-stack" style="padding-block: 2rem">\n      <h1>Hello Prismora</h1>\n      <pm-button>It works</pm-button>\n    </main>\n  </body>\n</html>\n`, 'starter page');
      if (p.modules !== '.') manual(`The packages of this workspace are in ${p.modules}/node_modules, so serve the workspace folder: a server that starts in this folder cannot reach them.`);
      if (o.font !== 'system') manual('Web fonts need a bundler (@prismora/fonts imports Fontsource packages); without one, the system font stack is used.');
      break;
    }
  }

  if (tailwind) {
    // An app that was set up before the order had a sheet of its own, or that loads the sheets itself.
    const loads = [...seen].filter((f) => /\.(?:[cm]?[jt]sx?|svelte|astro|html|css|scss|sass|less)$/.test(f) && !f.startsWith('vite.config') && !ordered.has(f));
    for (const f of loads) if (layered(f, read) === false) edit(f, importFirst(f, read(f), layersBeside(themePath(f, o.css))), LAYERS_WHY);
    if ([...seen].some((f) => read(f).includes(LAYERS))) create(layersBeside(o.css), LAYER_ORDER, LAYERS_WHY);
  }

  // The base styles may be where a person put them, without the theme. Above them, their default theme would win.
  const code = new Map([...app(), ...[...seen].map((f): [string, string] => [f, codeOf(read(f))])]);
  const loads = (sheet: string) => [...code.values()].some((one) => one.includes(sheet));
  for (const base of read(o.css) && !loads(posix.basename(o.css)) ? code.keys() : []) {
    if (!DONE.styles.test(code.get(base) ?? '')) continue;
    const paths = [...(o.font === 'system' || base.endsWith('.html') || loads('@prismora/fonts/') ? [] : [pairing(o.font)]), themePath(base, o.css)];
    const next = belowBase(read(base), paths);
    if (next) edit(base, next, 'your theme below the base styles');
    else todo(`Load your theme right below Prismora's base styles in ${base}:`, paths.join('\n'));
  }
  for (const [f, one] of code) if (DONE.styles.test(one)) seen.add(f);
  return [...seen];
}
