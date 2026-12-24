/**
 * Pages from a server. A framework looks for its markup as its server wrote it, so an element that is registered
 * earlier must not have added, moved or removed anything there: Svelte and Vue throw the page away, React draws it
 * again, Solid stops. Every demo of the catalog is rendered by React, Vue, Svelte and Solid themselves (the code the
 * catalog generates for them) and hydrated with all elements running. The four elements that do write into their own
 * children wait, through their wrappers, until the framework is done (packages/elements/src/own-children.ts).
 */
import { afterAll, beforeAll, describe, expect, setDefaultTimeout, test } from 'bun:test';
import type { BuildConfig, BunPlugin } from 'bun';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Browser, Page } from 'playwright-core';
import { CATALOG, snippet } from '@prismora/elements/catalog';
import manifest from '@prismora/elements/components.json' with { type: 'json' };
import { elementsDefined, launch, rendering, serve } from './serve';

setDefaultTimeout(120_000);
const root = join(import.meta.dir, '..');
const packages = join(root, 'packages/elements/node_modules');
const dir = mkdtempSync(join(tmpdir(), 'prismora-hydration-'));
/** The elements that write into their own children. */
const OWN = manifest.components.filter((c) => 'writesChildren' in c).map((c) => c.tag);

/** A demo in a page with a field, and a button after it that counts: does the application still find its way there? */
const source = (demo: string) => `<div><input name="typed" aria-label="Typed">${
  // The catalog writes a brace in a text as it is, and no compiler here reads that as text.
  demo.replace(/>[^<]+/g, (text) => text.replaceAll('{', '(').replaceAll('}', ')'))}<button id="plus">Clicked</button></div>`;
/** The generated code with a count in it. Every replacement must take place. */
function counting(code: string, ...pairs: [find: string | RegExp, put: string][]): string {
  return pairs.reduce((text, [find, put]) => {
    const next = text.replace(find, put);
    if (next === text) throw new Error(`Not in the generated code: ${find}\n${text}`);
    return next;
  }, code);
}
const BUTTON = '<button id="plus">Clicked</button>';
const START = /export default function Demo\(\) \{\n/;

interface Framework {
  /** The page of a demo in the framework's own language, and that compiled for the server or the browser. */
  code: (demo: string) => string;
  compile: (code: string, server: boolean) => Promise<{ contents: string; loader: 'js' | 'ts' | 'tsx' }>;
  /** What renders `Page` (and what the page's head needs), and what hydrates it in `target`; `says` takes what the framework reports. */
  server: string;
  client: string;
}

const svelte = async (code: string, server: boolean, filename = 'Demo.svelte') => {
  const { compile } = await import(join(packages, 'svelte/compiler/index.js'));
  return { contents: String(compile(code, { generate: server ? 'server' : 'client', filename }).js.code), loader: 'js' as const };
};
const FRAMEWORKS: Record<'react' | 'vue' | 'svelte' | 'solid', Framework> = {
  react: {
    code: (demo) => `import { useState } from 'react';\n${counting(snippet(source(demo), 'react'), [START, '$&  const [n, setN] = useState(0);\n'], [BUTTON, '<button id="plus" onClick={() => setN((n) => n + 1)}>Clicked {n}</button>'])}`,
    compile: async (code) => ({ contents: code, loader: 'tsx' }),
    server: "import { createElement } from 'react'; import { renderToString } from 'react-dom/server'; const render = (Page) => renderToString(createElement(Page));",
    client: "import { createElement } from 'react'; import { hydrateRoot } from 'react-dom/client'; const hydratePage = (Page, target, says) => hydrateRoot(target, createElement(Page), { onRecoverableError: says });",
  },
  vue: {
    code: (demo) => counting(snippet(source(demo), 'vue'), ['<script setup lang="ts">\n', "$&import { ref } from 'vue';\nconst n = ref(0);\n"], [BUTTON, '<button id="plus" @click="n++">Clicked {{ n }}</button>']),
    compile: async (code, server) => {
      const { parse, compileScript } = await import(join(packages, 'vue/compiler-sfc/index.mjs'));
      const { descriptor } = parse(code, { filename: 'Demo.vue' });
      const { content } = compileScript(descriptor, { id: 'demo', inlineTemplate: true, templateOptions: { ssr: server, ssrCssVars: [], compilerOptions: { isCustomElement: (tag: string) => tag.startsWith('pm-') } } });
      return { contents: content, loader: 'ts' };
    },
    server: "import { createSSRApp } from 'vue'; import { renderToString } from 'vue/server-renderer'; const render = (Page) => renderToString(createSSRApp(Page));",
    client: "import { createSSRApp } from 'vue'; const hydratePage = (Page, target) => createSSRApp(Page).mount(target);",
  },
  svelte: {
    code: (demo) => counting(snippet(source(demo), 'svelte'), ['<script lang="ts">\n', '$&  let n = $$state(0);\n'], [BUTTON, '<button id="plus" onclick={() => n++}>Clicked {n}</button>']),
    compile: svelte,
    server: "import { render as draw } from 'svelte/server'; const render = (Page) => draw(Page).body;",
    client: "import { hydrate } from 'svelte'; const hydratePage = (Page, target) => hydrate(Page, { target, recover: false });",
  },
  solid: {
    code: (demo) => `import { createSignal } from 'solid-js';\n${counting(snippet(source(demo), 'solid'), [START, '$&  const [n, setN] = createSignal(0);\n'], [BUTTON, '<button id="plus" onClick={() => setN(n() + 1)}>Clicked {n()}</button>'])}`,
    compile: async (code, server) => {
      const plugin = Bun.resolveSync('vite-plugin-solid', join(root, 'examples/solid-vite'));
      const [{ transformAsync }, solid] = await Promise.all([import(Bun.resolveSync('@babel/core', plugin)), import(Bun.resolveSync('babel-preset-solid', plugin))]);
      const out = await transformAsync(code.replace(/^import type .*$/gm, ''), { babelrc: false, configFile: false, filename: 'Demo.jsx', presets: [[solid.default, { generate: server ? 'ssr' : 'dom', hydratable: true }]] });
      return { contents: out.code, loader: 'js' };
    },
    server: "import { generateHydrationScript, renderToString } from 'solid-js/web'; export const head = generateHydrationScript(); const render = (Page, tag) => renderToString(() => Page({}), { renderId: tag });",
    client: "import { hydrate } from 'solid-js/web'; const hydratePage = (Page, target, says, tag) => hydrate(() => Page({}), target, { renderId: tag });",
  },
};

let browser: Browser;
let server: ReturnType<typeof serve>;

/** The demos built for one framework: the HTML of its server, by tag, and the script in `<name>/client.js`. */
async function build(name: keyof typeof FRAMEWORKS): Promise<{ html: Record<string, string>; head?: string }> {
  const framework = FRAMEWORKS[name];
  const run = async (side: 'server' | 'client', entry: string, options: Partial<BuildConfig>) => {
    const onServer = side === 'server';
    const plugin: BunPlugin = {
      name: 'demos',
      setup(build) {
        build.onLoad({ filter: /demo-[\w-]+\.txt$/ }, async ({ path }) => framework.compile(await Bun.file(path).text(), onServer));
        build.onLoad({ filter: /\.svelte$/ }, async ({ path }) => svelte(await Bun.file(path).text(), onServer, path));
      },
    };
    const file = join(dir, name, `${side}.ts`);
    await Bun.write(file, `${entry}\n${CATALOG.map(({ tag }, i) => `import D${i} from './demo-${tag}.txt';`).join('\n')}\nconst PAGES = { ${CATALOG.map(({ tag }, i) => `'${tag}': D${i}`).join(', ')} };\n${onServer
      ? 'export const html = {}; for (const [tag, Page] of Object.entries(PAGES)) html[tag] = await render(Page, tag);'
      : `import '@prismora/elements/define';
globalThis.hydratePages = () => {
  const said = [];
  for (const [tag, Page] of Object.entries(PAGES)) {
    const says = (error) => said.push(tag + ': ' + error);
    try { hydratePage(Page, document.getElementById('page-' + tag), says, tag); } catch (error) { says(error); }
  }
  return said;
};`}`);
    const built = await Bun.build({ entrypoints: [file], outdir: join(dir, name, onServer ? 'server' : '.'), define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'true', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'true' }, plugins: [plugin], jsx: { runtime: 'automatic', development: false }, ...options });
    if (!built.success) throw new AggregateError(built.logs, `${name} ${side}`);
  };
  await Promise.all(CATALOG.map(({ tag, demo }) => Bun.write(join(dir, name, `demo-${tag}.txt`), framework.code(demo))));
  await run('server', framework.server, { target: 'bun' });
  await run('client', framework.client, { target: 'browser', minify: true });
  return import(join(dir, name, 'server/server.js'));
}

/** A page with the demos in it, which remembers its nodes before any script of its own runs. */
async function open(name: string, html: Record<string, string>, head = ''): Promise<{ page: Page; said: string[] }> {
  const page = await browser.newPage();
  const said: string[] = [];
  page.on('pageerror', (error) => said.push(error.message));
  page.on('console', (message) => { if (['error', 'warning'].includes(message.type())) said.push(message.text()); });
  const url = `http://localhost:${server.port}/${name}.html`;
  await page.route(url, (route) => route.fulfill({
    contentType: 'text/html; charset=utf-8',
    body: `<!doctype html><html lang="en"><head><title>${name}</title><link rel="icon" href="data:,"><link rel="stylesheet" href="/foundation.css">${head}</head><body>
      ${Object.entries(html).map(([tag, body]) => `<section id="page-${tag}">${body}</section>`).join('\n')}
      <script>
        const OWN = '${OWN.join()}';
        const look = () => new Map([...document.querySelectorAll('section')].map((section) => [section.id.slice(5), [...section.querySelectorAll('*')].filter((el) => !el.parentElement.closest(OWN))
          .map((el) => [el, el.matches(OWN + ',#plus') ? '' : [...el.childNodes].map((node) => node instanceof Text ? node.data : '').join('')])]));
        const served = look();
        /** The demos where a node or a text is not the server's. */
        const changed = () => [...look()].filter(([tag, now]) => { const then = served.get(tag); return now.length !== then.length || now.some(([el, text], i) => el !== then[i][0] || text !== then[i][1]); }).map(([tag]) => tag);
      </script>
      <script type="module" src="/${name}/client.js"></script></body></html>`,
  }));
  await page.goto(url);
  await elementsDefined(page);
  // All have drawn themselves, but for those that wait for the framework.
  await page.evaluate(() => Promise.all([...document.querySelectorAll('*')].map((el) => (el.hasAttribute('defer-hydration') ? undefined : Reflect.get(el, 'updateComplete')))));
  await rendering(page, 2);
  return { page, said };
}
declare const changed: () => string[];
declare const hydratePages: () => string[];

beforeAll(async () => {
  mkdirSync(join(dir, 'node_modules'), { recursive: true });
  for (const name of ['react', 'react-dom', 'vue', 'svelte', 'solid-js']) symlinkSync(join(packages, name), join(dir, 'node_modules', name));
  symlinkSync(join(root, 'node_modules/@prismora'), join(dir, 'node_modules/@prismora'));
  await Bun.write(join(dir, 'foundation.css'), Bun.file(new URL(import.meta.resolve('@prismora/elements/css/foundation.css'))));
  server = serve(dir);
  browser = await launch();
}, 60_000);
afterAll(async () => { await browser?.close(); server?.stop(true); rmSync(dir, { recursive: true, force: true }); });

describe('a page from a server', () => {
  for (const name of ['react', 'vue', 'svelte', 'solid'] as const) test(`${name} finds every demo as its server wrote it`, async () => {
    const { html, head } = await build(name);
    expect(Object.keys(html)).toHaveLength(CATALOG.length);
    const { page, said } = await open(name, html, head);
    // The elements have run, and the visitor has begun.
    const before = await page.evaluate(() => changed());
    await page.locator('input[name="typed"]').evaluateAll((fields) => { for (const field of fields) if (field instanceof HTMLInputElement) field.value = 'typed'; });
    const reported = await page.evaluate(() => hydratePages());
    await rendering(page, 4);
    await page.locator('#plus').evaluateAll((buttons) => { for (const button of buttons) if (button instanceof HTMLElement) for (let i = 0; i < 3; i++) button.click(); });
    await rendering(page, 4);
    const pages = (selector: string, value: string) => page.locator(selector).evaluateAll((els, value) => els.filter((el) => (el instanceof HTMLInputElement ? el.value : el.textContent) !== value).map((el) => el.closest('section')?.id.slice(5)), value);
    expect({ before, reported, after: await page.evaluate(() => changed()), typed: await pages('input[name="typed"]', 'typed'), counted: await pages('#plus', 'Clicked 3'), said }).toEqual({ before: [], reported: [], after: [], typed: [], counted: [], said: [] });
    await page.close();
  });
});
