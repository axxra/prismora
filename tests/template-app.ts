/**
 * Compile the pages people get from prismora add. Use each reference app's installed
 * compiler and dependencies, without modifying the app or pulling packages from npm.
 */
import { existsSync, linkSync, mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { PATTERNS, PATTERN_ROUTES } from '../packages/elements/src/patterns';
import { noFlashScript } from '../packages/elements/src/theme/runtime';
import { FRAMEWORKS, scaffoldPage, type Framework } from '../packages/mcp/src/tools';

type Target = Framework | 'fyrqo';
const examples: Record<Target, string> = {
  html: 'react-vite', react: 'react-vite', vue: 'vue-vite', svelte: 'sveltekit',
  solid: 'solid-vite', angular: 'angular', fyrqo: 'fyrqo',
};
export const templateTargets: readonly Target[] = [...FRAMEWORKS, 'fyrqo'];
const root = join(import.meta.dir, '..');
const head = `<script data-prismora>${noFlashScript}</script><link rel="icon" href="data:,">`;

export const templateTarget = templateTargets.find((name) => name === process.env.PRISMORA_TEMPLATE);
if (process.env.PRISMORA_TEMPLATE && !templateTarget) throw new Error(`Expected PRISMORA_TEMPLATE to be one of ${templateTargets.join(', ')}`);

// These are the framework entry points. The page itself and every support module
// are written verbatim from scaffoldPage. Its own hooks must start the controls.
function mount(target: Exclude<Target, 'fyrqo' | 'html'>, code: string) {
  switch (target) {
    case 'react': return { ext: 'tsx', script: `import { createRoot } from 'react-dom/client'; import { createElement } from 'react'; import Page from './page.tsx'; createRoot(document.getElementById('root')).render(createElement(Page));` };
    case 'vue': return { ext: 'vue', script: `import { createApp } from 'vue'; import Page from './page.vue'; createApp(Page).mount('#root');` };
    case 'svelte': return { ext: 'svelte', script: `import { mount } from 'svelte'; import Page from './page.svelte'; mount(Page, { target: document.getElementById('root') });` };
    case 'solid': return { ext: 'tsx', script: `import { render } from 'solid-js/web'; import Page from './page.tsx'; render(() => Page({}), document.getElementById('root'));` };
    case 'angular': {
      const tag = code.match(/selector: '([^']+)'/)?.[1];
      const name = code.match(/export class (\w+)/)?.[1];
      if (!tag || !name) throw new Error('Missing Angular component or selector');
      return { ext: 'ts', tag, script: `import '@angular/compiler'; import { bootstrapApplication } from '@angular/platform-browser'; import { ${name} } from './page.ts'; bootstrapApplication(${name});` };
    }
  }
}

function viteConfig(target: Exclude<Target, 'fyrqo'>, input: string[]) {
  const vite = Bun.resolveSync('vite', join(root, 'examples/react-vite'));
  const plugins = {
    html: '', angular: '',
    react: `import plugin from '@vitejs/plugin-react';`,
    vue: `import plugin from '@vitejs/plugin-vue';`,
    svelte: `import { svelte as plugin } from '@sveltejs/vite-plugin-svelte';`,
    solid: `import plugin from 'vite-plugin-solid';`,
  };
  return `import { build } from ${JSON.stringify(vite)};
${plugins[target]}
await build({
  configFile: false, logLevel: 'error',
  plugins: [${plugins[target] ? 'plugin()' : ''}],
  resolve: { dedupe: ['react', 'react-dom', 'vue', 'svelte', 'solid-js'] },
  build: { target: 'esnext', minify: false, rolldownOptions: { input: ${JSON.stringify(input)} } },
});`;
}

export function buildTemplates(target: Target) {
  const area = join(root, '.preflight');
  mkdirSync(area, { recursive: true });
  const dir = mkdtempSync(join(area, 'templates-'));
  const clean = () => rmSync(dir, { recursive: true, force: true });
  const write = (name: string, body: string) => {
    const path = join(dir, name);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, body);
  };
  try {
    symlinkSync(join(root, 'examples', examples[target], 'node_modules'), join(dir, 'node_modules'), 'dir');
    write('package.json', '{"private":true,"type":"module"}');
    write('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'esnext', strict: true, exactOptionalPropertyTypes: true, experimentalDecorators: true } }));
    const input: string[] = [];
    for (const { id } of PATTERNS) {
      const base = `examples/${id}`;
      const folder = target === 'fyrqo' ? `src/routes/${base}/preview` : base;
      const page = scaffoldPage(id, target, { from: `${target === 'fyrqo' ? '../../../../' : '../../'}prismora/${id}` });
      for (const f of page.files) {
        const file = (target === 'fyrqo' ? 'src/' : '') + f.path;
        if (target === 'fyrqo' && f.path === `prismora/${id}/behavior.ts`) {
          // The island imports its behavior asynchronously. Signal only after
          // its real setup returns, preserving the emitted code and cleanup.
          write(join(dirname(file), 'generated.ts'), f.code);
          write(file, `import { setup as start } from './generated'
export const setup: typeof start = (...args) => {
  const stop = start(...args)
  document.documentElement.dataset.templateReady = ''
  return stop
}`);
        } else write(file, f.code);
      }
      if (target === 'fyrqo') {
        write(`${folder}/+page.tsx`, page.code);
        continue;
      }
      let body = page.code;
      if (target !== 'html') {
        const { ext, tag = 'div', script } = mount(target, page.code);
        write(`${folder}/page.${ext}`, page.code);
        body = `<${tag} id="root" class="pm-contents"></${tag}><script type="module">import '@prismora/elements/css'; ${script}</script>`;
      }
      const file = `${folder}/preview.html`;
      input.push(file);
      write(file, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}</head><body data-pm-preview>${body}</body></html>`);
    }
    if (target === 'fyrqo') {
      // One fixture contains every template. Site and reference app budgets are checked separately.
      write('fyrqo.config.ts', `import { staticAdapter } from 'fyrqo/adapters/static'
export default { adapter: staticAdapter(), app: { head: ${JSON.stringify(head)} }, budgets: { clientJs: 1024, css: 128 }, portable: false }`);
      write('src/routes/+layout.tsx', `import '@prismora/elements/css'
export const prerender = true
export default function Layout(props: import('fyrqo').ParentProps) { return <div data-pm-preview="" class="pm-contents">{props.children}</div> }`);
    } else write('build.mjs', viteConfig(target, input));
    const command = target === 'fyrqo' ? ['bun', 'node_modules/fyrqo/bin/fyrqo.ts', 'build'] : ['node', 'build.mjs'];
    const build = Bun.spawnSync(command, { cwd: dir, stdout: 'pipe', stderr: 'pipe' });
    if (build.exitCode !== 0) throw new Error(`${target} templates failed to build\n${build.stdout}\n${build.stderr}`);
    const path = join(dir, target === 'fyrqo' ? 'dist/static' : 'dist');
    // Generated links keep the app's actual routes. Also serve those as aliases
    // without compiling a second copy of any template.
    for (const [route, id] of Object.entries(PATTERN_ROUTES)) {
      const dest = join(path, route === '/' ? 'index.html' : route + '.html');
      const source = join(path, 'examples', id, 'preview');
      mkdirSync(dirname(dest), { recursive: true });
      linkSync(existsSync(source + '.html') ? source + '.html' : join(source, 'index.html'), dest);
    }
    return { path, clean };
  } catch (e) { clean(); throw e; }
}
