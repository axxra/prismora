/** `prismora add`: a component's example, a page template or the app shell, in the project's framework. */
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { pascalCase } from '@prismora/elements/utils/names';
import { FRAMEWORKS, PATTERN_IDS, getComponent, scaffoldPage, scaffoldShell, type Framework, type ScaffoldFile } from '@prismora/mcp/tools';
import { projectStyles } from './class-audit';
import { CliError, emit, flags, info, out } from './command';
import { settings } from './config';
import { editFile, holds, writeFiles, writeOrPrint } from './files';
import { browserModule, htmlDocument, htmlEntry, htmlTag, pageStyles, rel } from './html';
import { KINDS, type Kind, detectProject, isKind } from './init';
import { addStyleImports, angularStyles } from './wire';

/** TSX → JSX for projects without TypeScript: the generated pages only use type imports and style casts. */
const toJsx = (code: string) => code.replace(/^import type [^\n]*\n/gm, '').replaceAll(' as CSSProperties', '')
  .replace('useRef<HTMLDivElement>(null)', 'useRef(null)').replace('root.current!', 'root.current').replace('let root!: HTMLDivElement;', 'let root;')
  .replace('let stop: (() => void) | undefined;', 'let stop;').replace('(root: HTMLDivElement) =>', '(root) =>');

/**
 * A Qwik route from the HTML page: the markup is rendered as is (the elements are custom elements, registered by
 * src/root.tsx), and the icons it names are registered in the browser.
 */
function qwikRoute(code: string, core: string, styles: readonly string[], typed = true) {
  const { script, markup } = splitHtmlPage(code);
  const groups = [...script.matchAll(/import \{ ([^}]+) \} from '(@prismora\/icons(?:\/brands)?)';/g)];
  const icons = groups.map(([, list = '', path]) =>
    `const { ${list.replaceAll(' as ', ': ')} } = await import('${path}');`).join('\n    ');
  const iconLocals = groups.flatMap(([, list = '']) => list.split(', ').map((i) => i.replace(/^.* as /, ''))).join(', ');
  const data = script.match(/import \{ data \} from '([^']+)';/)?.[1];
  const behavior = script.match(/import \{ setup \} from '([^']+)';/)?.[1];
  const html = markup.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
  const task = icons || behavior;
  return `import { component$${behavior ? ', useSignal' : ''}${task ? ', useVisibleTask$' : ''} } from '${core}';
${styles.map((path) => `import '${path}';\n`).join('')}
// The page is plain HTML: Prismora components are custom elements, so Qwik renders the markup as it is.
const html = \`\n${html}\n\`;

export default component$(() => {${behavior ? `
  const root = useSignal${typed ? '<HTMLDivElement>' : ''}();` : ''}${task ? `
  // Icons and the page's behaviour start in the browser, once the document is ready.
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(async (${behavior ? '{ cleanup }' : ''}) => {${icons ? `
    const { registerIcons } = await import('@prismora/elements/icon');
    ${icons}
    registerIcons([${iconLocals}]);` : ''}${behavior ? `${data ? `
    const { data } = await import('${data}');` : ''}
    const { setup } = await import('${behavior}');
    cleanup(setup(root.value${typed ? '!' : ''}${data ? ', data' : ''}));` : ''}
  }, { strategy: 'document-ready' });` : ''}
  return <div${behavior ? ' ref={root}' : ''} style="display: contents" dangerouslySetInnerHTML={html} />;
});
`;
}

/** The HTML page is a module script followed by markup. */
function splitHtmlPage(code: string) {
  const script = code.match(/^<script type="module">\n([\s\S]*?)<\/script>\n*/);
  return { script: script?.[1] ?? '', markup: code.slice(script?.[0].length ?? 0).trim() };
}

/**
 * An Astro page from the HTML page. Astro bundles a <script> only in .astro files, and reads "{" in their markup as
 * an expression, so the markup goes in as a string and the script as a processed <script>.
 */
function astroPage(code: string, title: string, layout: string | undefined, themeCss: string | undefined, styles: readonly string[]) {
  const { script, markup } = splitHtmlPage(code);
  const html = markup.replaceAll('\\', '\\\\').replaceAll('`', '\\`').replaceAll('${', '\\${');
  const body = '<Fragment set:html={html} />';
  const lines = script.split('\n').map((l) => l.replace(/^ {2}/, '')).filter((l) => l !== "import '@prismora/elements/css';");
  const page = layout
    ? `<Layout title=${JSON.stringify(title)}>\n  ${body}\n</Layout>`
    : `${htmlTag('src/pages/index.astro')}\n  <head>\n    <meta charset="utf-8" />\n    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />\n    <title>${title}</title>\n    <script is:inline data-prismora set:html={noFlashScript}></script>\n  </head>\n  <body>\n    ${body}\n  </body>\n</html>`;
  const front = layout
    ? [`import Layout from '${layout}';`, ...styles.map((path) => `import '${path}';`)]
    : [...pageStyles(themeCss), `import { noFlashScript } from '@prismora/elements/theme';`];
  const scriptBody = lines.map((l) => (l ? `  ${l}` : l)).join('\n').replace(/\n+$/, '');
  return `---\n${front.join('\n')}\n\n// The page is plain HTML: Prismora components are custom elements, so Astro renders the markup as it is.\nconst html = \`\n${html}\n\`;\n---\n${page}\n\n<script>\n${scriptBody}\n</script>\n`;
}

function pageFiles(
  page: { title: string; code: string; files: readonly ScaffoldFile[] },
  base: string, entry: ReturnType<typeof htmlEntry> | undefined, css?: string,
) {
  if (entry) page.code = htmlDocument(entry, page.title, page.code, css);
  return page.files.map(f => {
    const file = join(base, f.path);
    return { file, code: entry?.standalone ? browserModule(f.code, file) : f.code, shared: f.shared };
  });
}

/**
 * Writes a page and the data and behaviour files it imports: all of them or none (half a template is worse than none).
 * The app shell's files belong to every application page. A copy that is there is kept, with --force too, unless the
 * app shell itself is asked for.
 */
function writePage(file: string, code: string, support: ReturnType<typeof pageFiles>, isShell = false) {
  const outputs = support.filter((f) => !(f.shared && existsSync(f.file) && !(isShell && flags.force)))
    .map((f) => ({ file: f.file, content: f.code })).filter((output) => !holds(output));
  writeFiles([...outputs, { file, content: code, fresh: true, option: '-o <file>' }]);
}

/**
 * Where a template's data and behaviour files go: `<source folder>/prismora/<id>/`, not beside the page (routers
 * treat every file in a pages folder as a route). The app shell's go to `prismora/app-shell/` in the same place.
 */
function templateBase(pages = 'src/pages'): string {
  const top = pages.split(/[\\/]/)[0]!;
  return top === 'src' || top === 'app' ? top : existsSync('src') ? 'src' : '.';
}

/** The project a command adds to, and the framework it writes code for. */
function projectTarget() {
  const s = settings();
  const project = detectProject(process.cwd());
  const kind = s.framework && isKind(s.framework) ? s.framework : project.kind;
  const fyrqo = flags.framework === 'fyrqo' || (!flags.framework && kind === 'fyrqo');
  const fw = fyrqo ? 'html' : (flags.framework === 'sveltekit' ? 'svelte' : (flags.framework as Framework | undefined)) ?? KINDS[kind].fw;
  if (!FRAMEWORKS.includes(fw)) throw new CliError(`--framework must be one of ${FRAMEWORKS.join(', ')}`);
  // Projects without TypeScript get .jsx pages.
  return { s, project, kind, fyrqo, fw, x: project.ts ? 'tsx' : 'jsx' };
}
type Target = ReturnType<typeof projectTarget>;

/** Code without the lines that import component sheets, or name them for Angular's global stylesheet. */
const withoutSheets = (code: string) => code.replace(/^\/\/ Add to src\/styles\.css[^\n]*\n(?=\/\/ +@import)/m, '')
  .replace(/^(?:\/\/ +@|[ \t]*)import '@prismora\/elements\/css\/components\/[\w-]+\.css';\n/gm, '');

/**
 * Fits the style sheets of the code to the project: one that loads every sheet needs no more, and an Angular project
 * has them in its global stylesheet. Returns what to do once the code is written to `file`.
 */
function fitStyles(p: { code?: string | undefined; styles: string[] }, { project, kind, fw }: Target, file?: string): () => void {
  if (!p.code || !p.styles.length) return () => {};
  const { every, imported } = projectStyles();
  if (every) p.styles = [];
  const global = file && kind === 'angular' && fw === 'angular' ? angularStyles(project.cwd) : undefined;
  if (every || global) p.code = withoutSheets(p.code);
  const add = p.styles.filter((path) => !imported.has(path.slice(path.lastIndexOf('/') + 1, -4)));
  return () => {
    if (!global || !add.length) return;
    editFile(global, (css) => addStyleImports(global, css, add));
    info(`${did('Added', 'Would add')} the styles of the page to ${global}: ${add.join(', ')}.`);
  };
}
/** What a command did, or with --dry-run would do. */
const did = (done: string, would: string) => (flags['dry-run'] ? would : done);
const extension = ({ fw, x }: Target) => ({ html: 'html', react: x, solid: x, vue: 'vue', svelte: 'svelte', angular: 'component.ts' })[fw];
const entryOf = ({ fw, fyrqo }: Target, file?: string) => (fw === 'html' && !fyrqo && file?.endsWith('.html') ? htmlEntry(file) : undefined);
const listed = (support: ReturnType<typeof pageFiles>) => support.map((f) => ({ path: f.file.replaceAll('\\', '/'), code: f.code }));

function addShell(t: Target) {
  const { s, project, kind, fyrqo, fw } = t;
  const base = existsSync('src') ? 'src' : kind === 'react-router' || (kind === 'nuxt' && existsSync('app')) ? 'app' : '.';
  let file = flags.out;
  if (!file && flags.write) {
    file = fyrqo ? join(dirname(s.pages ?? 'src/routes'), 'components', 'AppShell.tsx') : fw === 'angular' ? join(base, 'app', 'app-shell', 'app-shell.component.ts')
      : fw === 'svelte' ? join(base, kind === 'sveltekit' ? 'lib' : 'components', 'AppShell.svelte')
        : fw === 'html' ? 'app-shell.html' : join(base, 'components', `AppShell.${extension(t)}`);
  }
  // The workspace switcher and the command palette run from prismora/app-shell/, the folder application templates use.
  const supportBase = templateBase(s.pages);
  const supportDir = join(supportBase, 'prismora', 'app-shell');
  const entry = entryOf(t, file);
  const p = scaffoldShell(fyrqo ? 'fyrqo' : fw, { js: entry?.standalone || !project.ts, from: file ? rel(file, supportDir) : fyrqo ? '../prismora/app-shell' : './prismora/app-shell' });
  if (!project.ts && (fw === 'react' || fw === 'solid')) p.code = toJsx(p.code).replace(/\((\{ children \}|props): \{[^)]*\}\)/, '($1)');
  // Icons register in the browser: in the Next App Router the shell is a client component (its children need not be).
  if (kind === 'next' && fw === 'react' && !p.code.startsWith("'use client'")) p.code = `'use client';\n\n${p.code}`;
  const addStyles = fitStyles(p, t, file);
  const support = pageFiles(p, supportBase, entry, s.css);
  if (flags.json) return emit({ ...p, files: listed(support) }, () => '');
  info(`${p.title} (${p.framework}) — ${p.description}\n${p.usage}\n`);
  if (file) {
    writePage(file, p.code, support, true);
    return addStyles();
  }
  info(`The shell imports ${support.map((f) => f.file).join(', ')}. Run with --write to create the shell and both files.\n`);
  out(p.code);
}

/** Where a template goes: the project's own routing folder when the code is for its framework. */
function pagePath(name: string, dir: string, t: Target): string {
  const { kind, fw, x } = t;
  const pascal = pascalCase(name);
  if (KINDS[kind].fw !== fw) return join(dir, `${pascal}.${extension(t)}`);
  const byKind: Record<Kind, string> = {
    // App Router: <dir>/<name>/page.tsx; Pages Router (pages/ folder): <dir>/<name>.tsx.
    next: /(^|[\\/])pages$/.test(dir) ? join(dir, `${name}.${x}`) : join(dir, name, `page.${x}`),
    'react-router': join(dir, `${name}.${x}`), 'tanstack-start': join(dir, `${name}.${x}`), 'solid-start': join(dir, `${name}.${x}`),
    preact: join(dir, `${pascal}.${x}`), lit: join(dir, `${name}.html`), sveltekit: join(dir, name, '+page.svelte'), nuxt: join(dir, `${name}.vue`),
    react: join(dir, `${pascal}.${x}`), solid: join(dir, `${pascal}.${x}`), vue: join(dir, `${pascal}.vue`), svelte: join(dir, `${pascal}.svelte`),
    astro: join(dir, `${name}.astro`), angular: join(dir, name, `${name}.component.ts`), html: join(dir, `${name}.html`),
    fyrqo: join(dir, name, '+page.tsx'), qwik: join(dir, name, `index.${x}`),
  };
  return byKind[kind];
}

/** The page as the project's own framework routes it. */
function routedPage(p: { title: string; code: string; styles: string[] }, name: string, file: string, { s, project, kind, fw }: Target): string {
  if (KINDS[kind].fw !== fw) return p.code;
  if (kind === 'qwik' && /index\.[jt]sx$/.test(file)) return qwikRoute(p.code, '@qwik.dev/core' in project.deps ? '@qwik.dev/core' : '@builder.io/qwik', p.styles, project.ts);
  if (kind === 'astro' && file.endsWith('.astro')) {
    const layout = ['src/layouts/Layout.astro', 'src/layouts/BaseLayout.astro', 'src/layouts/Base.astro'].find((f) => existsSync(f));
    return astroPage(p.code, p.title, layout && rel(file, layout), s.css ? rel(file, s.css) : undefined, p.styles);
  }
  // App Router pages are Server Components: icons must be registered in the browser, so the page is a client page.
  if (kind === 'next' && /page\.[jt]sx$/.test(file) && p.code.includes('registerIcons(') && !p.code.startsWith("'use client'")) return `'use client';\n\n${p.code}`;
  // TanStack file routes export Route; the router plugin regenerates routeTree.gen.ts on the next dev/build.
  if (kind === 'tanstack-start') return `${p.code}\n\nimport { createFileRoute } from '@tanstack/react-router';\nexport const Route = createFileRoute('/${name}')({ component: ${p.code.match(/export default function (\w+)/)?.[1] ?? pascalCase(name)} });\n`;
  return p.code;
}

/** The files that draw what is around the pages of a folder, and the place in them where the page goes. */
const LAYOUTS = ['+layout.tsx', '+layout.jsx', '+layout.svelte', 'layout.tsx', 'layout.jsx', 'layout.js', '_app.tsx', '_app.jsx', '__root.tsx', '__root.jsx', 'root.tsx', 'root.jsx',
  'app.tsx', 'app.jsx', 'app.vue', 'layouts/default.vue', 'app.html', 'app.component.html', 'layouts/Layout.astro', 'layouts/BaseLayout.astro', 'layouts/Base.astro'];
const PAGE_PLACE = /\{(?:props\.)?children\}|\{@render children|<(?:slot|Slot|Outlet|RouterOutlet|router-outlet|NuxtPage|Component)\b/;

/** A document has one `<main>`: the template's own is a `<div>` where a layout above the page has the page in its `<main>`. */
function oneMain(code: string, file: string): string {
  if (!/<main\b/.test(code)) return code;
  const wraps = (layout: string) => existsSync(layout) && (readFileSync(layout, 'utf8').match(/<main\b[\s\S]*?<\/main>/g) ?? []).some((main) => PAGE_PLACE.test(main));
  for (let dir = dirname(file); ; dir = dirname(dir)) {
    const layout = LAYOUTS.map((name) => join(dir, name)).find(wraps);
    if (layout) {
      info(`${layout} has the page in a <main> already: the <main> of this template is a <div>.`);
      return code.replace(/<main\b/g, '<div').replaceAll('</main>', '</div>');
    }
    if (dir === dirname(dir)) return code;
  }
}

/** React Router 7 lists routes in app/routes.ts: register the new page there. */
function registerRoute(name: string, x: string) {
  const routes = ['app/routes.ts', 'app/routes.js'].find((f) => existsSync(f));
  const src = routes ? readFileSync(routes, 'utf8') : '';
  const page = `routes/${name}.${x}`;
  const entry = `route('${name}', '${page}')`;
  if (routes && !src.includes(page) && /\]\s*satisfies\s+RouteConfig/.test(src)) {
    editFile(routes, (code) => code.replace(/\n?\]\s*satisfies\s+RouteConfig/, (m) => `,\n  ${entry},${m.startsWith('\n') ? m : `\n${m}`}`).replace(/,\s*,/, ',')
      .replace(/import\s*\{([^}]*)\}\s*from\s*['"]@react-router\/dev\/routes['"]/, (all, names: string) => (/\broute\b/.test(names) ? all : all.replace(names, `${names.trimEnd()}, route `))));
    info(`${did('Registered', 'Would register')} /${name} in ${routes}.`);
  } else if (!src.includes(page)) info(`Add ${entry} to app/routes.ts.`);
}

function addPage(name: string, t: Target) {
  const { s, project, kind, fyrqo, fw, x } = t;
  const dir = s.pages ?? (fyrqo ? 'src/routes' : 'src/pages');
  const file = flags.out ?? (flags.write ? pagePath(name, dir, t) : undefined);
  const base = templateBase(dir);
  const supportDir = join(base, 'prismora', name);
  const target = file ?? (fyrqo ? join(dir, name, '+page.tsx') : undefined);
  const entry = entryOf(t, file);
  const p = scaffoldPage(name, fyrqo ? 'fyrqo' : fw, { js: entry?.standalone || (!project.ts && !fyrqo), from: target ? rel(target, supportDir) : `./prismora/${name}` });
  if (!project.ts && (fw === 'react' || fw === 'solid')) p.code = toJsx(p.code);
  // Preact has its own hooks; the React wrappers work through the preset's compat alias.
  if (kind === 'preact' && fw === 'react') p.code = p.code.replace("import { useEffect, useRef } from 'react';", "import { useEffect, useRef } from 'preact/hooks';").replace("'use client';\n", '');
  const addStyles = fitStyles(p, t, file);
  const support = pageFiles(p, base, entry, s.css);
  if (flags.json) return emit({ ...p, files: listed(support) }, () => '');
  // The setup hint is for projects that have not run init yet (init writes prismora.json).
  info(`${p.title} (${p.framework}) — ${p.description}\n${s.framework ? '' : `${p.setup}\n`}`);
  if (!file) {
    if (support.length) info(`This page imports ${support.map((f) => f.file).join(', ')}. Run with --write to create the page and ${support.length === 1 ? 'that file' : 'those files'}, or --json to get them all.\n`);
    return out(p.code);
  }
  if (kind === 'fyrqo' && file.endsWith('+page.tsx')) info('Check the compressed sizes with fyrqo build. A full dashboard can exceed the default per-app JavaScript budget. See https://www.fyrqo.com/docs/budgets');
  const code = routedPage(p, name, file, t);
  writePage(file, KINDS[kind].fw === fw ? oneMain(code, file) : code, support);
  addStyles();
  if (kind === 'react-router' && KINDS[kind].fw === fw) registerRoute(name, x);
}

export function addCmd(name: string | undefined) {
  if (!name) throw new CliError('Usage: prismora add <component|pattern|app-shell>');
  const t = projectTarget();
  if (name === 'app-shell') return addShell(t);
  if (PATTERN_IDS.includes(name)) return addPage(name, t);
  let c: ReturnType<typeof getComponent>;
  try { c = getComponent(name, t.fyrqo ? 'fyrqo' : t.fw); } catch {
    throw new CliError(`"${name}" is not a component, a pattern or app-shell. Run prismora list (components) or prismora list patterns.`);
  }
  if (flags.write && !flags.out) throw new CliError(`--write finds the place of a pattern or of app-shell. Name the file for ${c.tag}: prismora add ${name} -o <file>`);
  const example = { code: c.example, styles: c.styles };
  const addStyles = fitStyles(example, t, flags.out);
  if (flags.json) return emit({ ...c, example: example.code, styles: example.styles }, () => '');
  info(`${c.tag} — ${c.description.split('\n')[0]}\nDocs: ${c.docs}\n`);
  writeOrPrint(example.code ?? `<${c.tag}></${c.tag}>`, flags.out, { fresh: true });
  addStyles();
}
