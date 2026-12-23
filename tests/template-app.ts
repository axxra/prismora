/**
 * Compile the pages people get from prismora add. Use each reference app's installed
 * compiler and dependencies, without modifying the app or pulling packages from npm.
 *
 * An app loads the foundation and the default theme once, as the setup of every page says. The sheets for the
 * classes of a page come with the page.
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
const foundation = '@prismora/elements/css/foundation.css';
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

/**
 * The framework's own check of the pages, as strict as this repository: it knows the props of the wrappers, and what it
 * warns of would stand in the log of every app that has the page. React and Solid pages: tools/check-templates.ts.
 * Vue's checker is not among the packages here. Svelte warns of " />" on an empty element and reads it as it is meant,
 * and of `use:` in the wrappers, which are the package's own files and not the app's.
 */
const CHECKS: Partial<Record<Target, string[]>> = {
  svelte: ['svelte-check/bin/svelte-check', '--tsconfig', 'tsconfig.json', '--fail-on-warnings', '--compiler-warnings', 'element_invalid_self_closing_tag:ignore,action_deprecated:ignore'],
  angular: ['@angular/compiler-cli/bundles/src/bin/ngc.js', '-p', 'tsconfig.json'],
};

function check(target: Target, dir: string) {
  const [checker, ...args] = CHECKS[target] ?? [];
  if (!checker) return;
  writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({
    extends: '../../tsconfig.base.json',
    compilerOptions: { target: 'esnext', noEmit: true, types: [], experimentalDecorators: true, noPropertyAccessFromIndexSignature: true, noImplicitReturns: true },
    angularCompilerOptions: { strictTemplates: true },
    include: ['examples', 'stylesheets.d.ts'],
  }));
  // The published package has types for its stylesheets (tools/pack.ts), the workspace has none.
  writeFileSync(join(dir, 'stylesheets.d.ts'), "declare module '@prismora/elements/css/*';\n");
  const run = Bun.spawnSync(['node', join(root, 'packages/elements/node_modules', checker), ...args], { cwd: dir, stdout: 'pipe', stderr: 'pipe' });
  if (run.exitCode !== 0) throw new Error(`${target} templates do not type-check\n${run.stdout}\n${run.stderr}`);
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
        // The Angular CLI reads the page's sheets from src/styles.css, where its first lines say to add them.
        const styles = [foundation, ...(target === 'angular' ? [...page.code.matchAll(/^\/\/   @import '([^']+)';$/gm)].flatMap(([, sheet]) => sheet ?? []) : [])];
        body = `<${tag} id="root" class="pm-contents"></${tag}><script type="module">${styles.map((sheet) => `import '${sheet}'; `).join('')}${script}</script>`;
      }
      const file = `${folder}/preview.html`;
      input.push(file);
      write(file, `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}</head><body data-pm-preview>${body}</body></html>`);
    }
    if (target === 'fyrqo') {
      // One fixture contains every template. Site and reference app budgets are checked separately.
      write('fyrqo.config.ts', `import { staticAdapter } from 'fyrqo/adapters/static'
export default { adapter: staticAdapter(), app: { head: ${JSON.stringify(head)} }, budgets: { clientJs: 1024, css: 128 }, portable: false }`);
      write('src/routes/+layout.tsx', `import '${foundation}'
export const prerender = true
export default function Layout(props: import('fyrqo').ParentProps) { return <div data-pm-preview="" class="pm-contents">{props.children}</div> }`);
    } else write('build.mjs', viteConfig(target, input));
    check(target, dir);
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
