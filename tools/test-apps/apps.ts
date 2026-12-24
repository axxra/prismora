/**
 * The frameworks tested by tools/test-apps.ts: how each app is created (the framework's own scaffolder), the small
 * app written into it, and how its production build is made and served.
 *
 * Every app renders the same contract, checked by browser.ts:
 *   #mode  light/dark button (ThemeController)
 *   #demo  pm-input "Name" (starts "Ada"), pm-switch (on), pm-select #plan (free/team/enterprise), #btn (count + toast),
 *          #open-dialog → pm-dialog #dlg, pm-icon #ok
 *   #state "Hello <name> · notifications on|off · clicks N · plan <plan>"
 *   the dashboard page written by `prismora add dashboard --write`, at templateUrl (in #template when embedded)
 */
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

export interface App {
  id: string;
  /** `prismora init --framework` value */
  framework: string;
  /** Scaffold command, run in testing/ (creates testing/<id>) */
  create: string;
  /** Run `prismora add dashboard --write` and check the page it writes */
  addFramework: boolean;
  /** Where the generated dashboard renders: '/' means inside #template on the main page */
  templateUrl: string;
  build: string;
  /** Static output folder, or a command that serves the production build on $PORT */
  serve: { dir: string } | { cmd: string };
  write: (dir: string) => void;
}

const put = (dir: string, file: string, content: string) => writeFileSync(join(dir, file), content);
const blank = (dir: string, ...files: string[]) => { for (const f of files) if (existsSync(join(dir, f))) writeFileSync(join(dir, f), ''); };
const STATE = 'Hello {name} · notifications {on ? \'on\' : \'off\'} · clicks {clicks} · plan {plan}';
const OPTIONS = '<option value="free">Free</option><option value="team">Team</option><option value="enterprise">Enterprise</option>';

/* ---------- React (Vite) and Next.js: the same component, Next adds 'use client' ---------- */
const reactApp = (opts: { next?: boolean | undefined }) => `${opts.next ? "'use client';\n" : ''}import { useEffect, useState } from 'react';
import { Button, Dialog, Icon, Input, Select, Switch, toast } from '@prismora/elements/react';
import { registerIcons } from '@prismora/elements/icon';
import { check, moon, sun } from '@prismora/icons';
import { ThemeController } from '@prismora/elements/theme';
${opts.next ? '' : "import Dashboard from './pages/Dashboard';\n"}
registerIcons([check, moon, sun]);

export default function App() {
  const [name, setName] = useState('Ada');
  const [on, setOn] = useState(true);
  const [clicks, setClicks] = useState(0);
  const [plan, setPlan] = useState('free');
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeController>();
  const [dark, setDark] = useState(false);
  useEffect(() => {
    const t = new ThemeController();
    setTheme(t);
    setDark(t.resolvedMode === 'dark');
    return t.subscribe(() => setDark(t.resolvedMode === 'dark'));
  }, []);

  return (
    <>
      <header className="pm-cluster" style={{ padding: 'var(--pm-space-4)' }}>
        <strong>Prismora test app</strong>
        <span className="pm-spacer" />
        <Button id="mode" variant="ghost" iconStart={dark ? 'sun' : 'moon'} onClick={() => theme?.set({ mode: dark ? 'light' : 'dark' })}>{dark ? 'Light' : 'Dark'} mode</Button>
      </header>
      <main id="demo" className="pm-container pm-stack" style={{ maxInlineSize: '32rem' }}>
        <Input label="Name" value={name} onPmInput={(e) => setName((e.target as HTMLInputElement).value)} />
        <Switch checked={on} onPmChange={(e) => setOn((e.target as HTMLInputElement).checked)}>Email notifications</Switch>
        <Select id="plan" label="Plan" value={plan} onPmChange={(e) => setPlan((e.target as HTMLSelectElement).value)}>
          <option value="free">Free</option><option value="team">Team</option><option value="enterprise">Enterprise</option>
        </Select>
        <div className="pm-cluster">
          <Button id="btn" variant="solid" onClick={() => { setClicks((c) => c + 1); toast({ title: 'Saved', tone: 'success' }); }}>Save</Button>
          <Button id="open-dialog" variant="outline" onClick={() => setOpen(true)}>Open dialog</Button>
          <Icon id="ok" name="check" />
        </div>
        <p id="state">${STATE}</p>
        <Dialog id="dlg" heading="Hello" open={open} onPmClose={() => setOpen(false)}><p>Press Escape to close.</p></Dialog>
      </main>
${opts.next ? '' : '      <section id="template"><Dashboard /></section>\n'}    </>
  );
}
`;

/* ---------- Vue (Vite) and Nuxt ---------- */
const vueApp = (opts: { dashboard: boolean }) => `<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { Button, Dialog, Icon, Input, Select, Switch, toast } from '@prismora/elements/vue';
import { registerIcons } from '@prismora/elements/icon';
import { check, moon, sun } from '@prismora/icons';
import { ThemeController } from '@prismora/elements/theme';
${opts.dashboard ? "import Dashboard from './pages/Dashboard.vue';\n" : ''}
registerIcons([check, moon, sun]);
const name = ref('Ada');
const on = ref(true);
const clicks = ref(0);
const plan = ref('free');
const open = ref(false);
const dark = ref(false);
let theme: ThemeController | undefined;
let off: (() => void) | undefined;
onMounted(() => {
  theme = new ThemeController();
  dark.value = theme.resolvedMode === 'dark';
  off = theme.subscribe(() => { dark.value = theme!.resolvedMode === 'dark'; });
});
onUnmounted(() => off?.());
function save() { clicks.value++; toast({ title: 'Saved', tone: 'success' }); }
</script>

<template>
  <header class="pm-cluster" style="padding: var(--pm-space-4)">
    <strong>Prismora test app</strong>
    <span class="pm-spacer" />
    <Button id="mode" variant="ghost" :icon-start="dark ? 'sun' : 'moon'" @click="theme?.set({ mode: dark ? 'light' : 'dark' })">{{ dark ? 'Light' : 'Dark' }} mode</Button>
  </header>
  <main id="demo" class="pm-container pm-stack" style="max-inline-size: 32rem">
    <Input v-model="name" label="Name" />
    <Switch v-model="on">Email notifications</Switch>
    <Select id="plan" v-model="plan" label="Plan">${OPTIONS}</Select>
    <div class="pm-cluster">
      <Button id="btn" variant="solid" @click="save">Save</Button>
      <Button id="open-dialog" variant="outline" @click="open = true">Open dialog</Button>
      <Icon id="ok" name="check" />
    </div>
    <p id="state">Hello {{ name }} · notifications {{ on ? 'on' : 'off' }} · clicks {{ clicks }} · plan {{ plan }}</p>
    <Dialog id="dlg" heading="Hello" :open="open" @pm-close="open = false"><p>Press Escape to close.</p></Dialog>
  </main>
${opts.dashboard ? '  <section id="template"><Dashboard /></section>\n' : ''}</template>
`;

/* ---------- Svelte (Vite) and SvelteKit ---------- */
const svelteApp = (opts: { dashboard: boolean }) => `<script lang="ts">
  import { onMount } from 'svelte';
  import { Button, Dialog, Icon, Input, Select, Switch, toast } from '@prismora/elements/svelte';
  import { registerIcons } from '@prismora/elements/icon';
  import { check, moon, sun } from '@prismora/icons';
  import { ThemeController } from '@prismora/elements/theme';
${opts.dashboard ? "  import Dashboard from './pages/Dashboard.svelte';\n" : ''}
  registerIcons([check, moon, sun]);
  let name = $state('Ada');
  let on = $state(true);
  let clicks = $state(0);
  let plan = $state('free');
  let open = $state(false);
  let dark = $state(false);
  let theme: ThemeController | undefined;
  onMount(() => {
    theme = new ThemeController();
    dark = theme.resolvedMode === 'dark';
    return theme.subscribe(() => (dark = theme!.resolvedMode === 'dark'));
  });
</script>

<header class="pm-cluster" style="padding: var(--pm-space-4)">
  <strong>Prismora test app</strong>
  <span class="pm-spacer"></span>
  <Button id="mode" variant="ghost" iconStart={dark ? 'sun' : 'moon'} onclick={() => theme?.set({ mode: dark ? 'light' : 'dark' })}>{dark ? 'Light' : 'Dark'} mode</Button>
</header>
<main id="demo" class="pm-container pm-stack" style="max-inline-size: 32rem">
  <Input label="Name" bind:value={name} />
  <Switch bind:checked={on}>Email notifications</Switch>
  <Select id="plan" label="Plan" bind:value={plan}>${OPTIONS}</Select>
  <div class="pm-cluster">
    <Button id="btn" variant="solid" onclick={() => { clicks++; toast({ title: 'Saved', tone: 'success' }); }}>Save</Button>
    <Button id="open-dialog" variant="outline" onclick={() => (open = true)}>Open dialog</Button>
    <Icon id="ok" name="check" />
  </div>
  <p id="state">${STATE}</p>
  <Dialog id="dlg" heading="Hello" {open} onPmClose={() => (open = false)}><p>Press Escape to close.</p></Dialog>
</main>
${opts.dashboard ? '<section id="template"><Dashboard /></section>\n' : ''}`;

/* ---------- Solid (Vite): the elements directly, with prop: and on: ---------- */
const solidApp = `import { createSignal, onCleanup } from 'solid-js';
import '@prismora/elements/button';
import '@prismora/elements/dialog';
import '@prismora/elements/icon';
import '@prismora/elements/input';
import '@prismora/elements/select';
import '@prismora/elements/switch';
import { registerIcons } from '@prismora/elements/icon';
import { check, moon, sun } from '@prismora/icons';
import { toast } from '@prismora/elements/solid';
import { ThemeController } from '@prismora/elements/theme';
import Dashboard from './pages/Dashboard';

registerIcons([check, moon, sun]);

export default function App() {
  const [name, setName] = createSignal('Ada');
  const [on, setOn] = createSignal(true);
  const [clicks, setClicks] = createSignal(0);
  const [plan, setPlan] = createSignal('free');
  const [open, setOpen] = createSignal(false);
  const theme = new ThemeController();
  const [dark, setDark] = createSignal(theme.resolvedMode === 'dark');
  onCleanup(theme.subscribe(() => setDark(theme.resolvedMode === 'dark')));
  return (
    <>
      <header class="pm-cluster" style={{ padding: 'var(--pm-space-4)' }}>
        <strong>Prismora test app</strong>
        <span class="pm-spacer" />
        <pm-button id="mode" variant="ghost" icon-start={dark() ? 'sun' : 'moon'} onClick={() => theme.set({ mode: dark() ? 'light' : 'dark' })}>{dark() ? 'Light' : 'Dark'} mode</pm-button>
      </header>
      <main id="demo" class="pm-container pm-stack" style={{ 'max-inline-size': '32rem' }}>
        <pm-input label="Name" prop:value={name()} onPm-input={(e) => setName((e.target as HTMLInputElement).value)} />
        <pm-switch prop:checked={on()} onPm-change={(e) => setOn((e.target as HTMLInputElement).checked)}>Email notifications</pm-switch>
        <pm-select id="plan" label="Plan" prop:value={plan()} onPm-change={(e) => setPlan((e.target as HTMLSelectElement).value)}>${OPTIONS}</pm-select>
        <div class="pm-cluster">
          <pm-button id="btn" variant="solid" onClick={() => { setClicks((c) => c + 1); toast({ title: 'Saved', tone: 'success' }); }}>Save</pm-button>
          <pm-button id="open-dialog" variant="outline" onClick={() => setOpen(true)}>Open dialog</pm-button>
          <pm-icon id="ok" name="check" />
        </div>
        <p id="state">Hello {name()} · notifications {on() ? 'on' : 'off'} · clicks {clicks()} · plan {plan()}</p>
        <pm-dialog id="dlg" heading="Hello" prop:open={open()} onPm-close={() => setOpen(false)}><p>Press Escape to close.</p></pm-dialog>
      </main>
      <section id="template"><Dashboard /></section>
    </>
  );
}
`;

/* ---------- Angular: elements + CUSTOM_ELEMENTS_SCHEMA + ngModel through PRISMORA_FORMS ---------- */
const angularApp = `import { CUSTOM_ELEMENTS_SCHEMA, Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PRISMORA_FORMS, toast } from '@prismora/elements/angular';
import { registerIcons } from '@prismora/elements/icon';
import { check, moon, sun } from '@prismora/icons';
import { ThemeController } from '@prismora/elements/theme';
import { DashboardPageComponent } from './dashboard/dashboard.component';

registerIcons([check, moon, sun]);

@Component({
  selector: 'app-root',
  imports: [FormsModule, ...PRISMORA_FORMS, DashboardPageComponent],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: \`
    <header class="pm-cluster" style="padding: var(--pm-space-4)">
      <strong>Prismora test app</strong>
      <span class="pm-spacer"></span>
      <pm-button id="mode" variant="ghost" [attr.icon-start]="dark() ? 'sun' : 'moon'" (click)="toggleMode()">{{ dark() ? 'Light' : 'Dark' }} mode</pm-button>
    </header>
    <main id="demo" class="pm-container pm-stack" style="max-inline-size: 32rem">
      <pm-input label="Name" [(ngModel)]="name"></pm-input>
      <pm-switch [(ngModel)]="on">Email notifications</pm-switch>
      <pm-select id="plan" label="Plan" [(ngModel)]="plan">${OPTIONS}</pm-select>
      <div class="pm-cluster">
        <pm-button id="btn" variant="solid" (click)="save()">Save</pm-button>
        <pm-button id="open-dialog" variant="outline" (click)="open.set(true)">Open dialog</pm-button>
        <pm-icon id="ok" name="check"></pm-icon>
      </div>
      <p id="state">Hello {{ name() }} · notifications {{ on() ? 'on' : 'off' }} · clicks {{ clicks() }} · plan {{ plan() }}</p>
      <pm-dialog id="dlg" heading="Hello" [open]="open()" (pm-close)="open.set(false)"><p>Press Escape to close.</p></pm-dialog>
    </main>
    <section id="template"><app-dashboard></app-dashboard></section>
  \`,
})
export class App {
  readonly name = signal('Ada');
  readonly on = signal(true);
  readonly plan = signal('free');
  readonly clicks = signal(0);
  readonly open = signal(false);
  readonly theme = new ThemeController();
  readonly dark = signal(this.theme.resolvedMode === 'dark');
  constructor() { this.theme.subscribe(() => this.dark.set(this.theme.resolvedMode === 'dark')); }
  toggleMode() { this.theme.set({ mode: this.dark() ? 'light' : 'dark' }); }
  save() { this.clicks.update((c) => c + 1); toast({ title: 'Saved', tone: 'success' }); }
}
`;

/* ---------- Plain HTML (Vite vanilla) and Astro: elements + a small script ---------- */
const vanillaMarkup = `<header class="pm-cluster" style="padding: var(--pm-space-4)">
  <strong>Prismora test app</strong>
  <span class="pm-spacer"></span>
  <pm-button id="mode" variant="ghost" icon-start="moon">Dark mode</pm-button>
</header>
<main id="demo" class="pm-container pm-stack" style="max-inline-size: 32rem">
  <pm-input id="name" label="Name" value="Ada"></pm-input>
  <pm-switch id="notify" checked>Email notifications</pm-switch>
  <pm-select id="plan" label="Plan" value="free">${OPTIONS}</pm-select>
  <div class="pm-cluster">
    <pm-button id="btn" variant="solid">Save</pm-button>
    <pm-button id="open-dialog" variant="outline" commandfor="dlg" command="--open">Open dialog</pm-button>
    <pm-icon id="ok" name="check"></pm-icon>
  </div>
  <p id="state"></p>
  <pm-dialog id="dlg" heading="Hello"><p>Press Escape to close.</p></pm-dialog>
</main>`;
const vanillaScript = (elements: string) => `${elements}import { registerIcons } from '@prismora/elements/icon';
import { toast } from '@prismora/elements/toast';
import { check, moon, sun } from '@prismora/icons';
import { ThemeController } from '@prismora/elements/theme';

registerIcons([check, moon, sun]);
const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T & { value: string; checked: boolean };
const s = { name: 'Ada', on: true, clicks: 0, plan: 'free' };
const render = () => { $('state').textContent = \`Hello \${s.name} · notifications \${s.on ? 'on' : 'off'} · clicks \${s.clicks} · plan \${s.plan}\`; };
$('name').addEventListener('pm-input', () => { s.name = $('name').value; render(); });
$('notify').addEventListener('pm-change', () => { s.on = $('notify').checked; render(); });
$('plan').addEventListener('pm-change', () => { s.plan = $('plan').value; render(); });
$('btn').addEventListener('click', () => { s.clicks++; render(); toast({ title: 'Saved', tone: 'success' }); });
const theme = new ThemeController();
const mode = $('mode');
const showMode = () => { const dark = theme.resolvedMode === 'dark'; mode.textContent = dark ? 'Light mode' : 'Dark mode'; mode.setAttribute('icon-start', dark ? 'sun' : 'moon'); };
mode.addEventListener('click', () => theme.set({ mode: theme.resolvedMode === 'dark' ? 'light' : 'dark' }));
theme.subscribe(showMode);
showMode();
render();
`;

/* ---------- SolidStart: SSR, so elements register in entry-client (init) and the theme starts in onMount ---------- */
const solidStartApp = solidApp
  .replace(/import '@prismora\/elements\/(button|dialog|icon|input|select|switch)';\n/g, '')
  .replace("import { createSignal, onCleanup } from 'solid-js';", "import { createSignal, onCleanup, onMount } from 'solid-js';")
  .replace("import Dashboard from './pages/Dashboard';\n", '')
  .replace(`  const theme = new ThemeController();
  const [dark, setDark] = createSignal(theme.resolvedMode === 'dark');
  onCleanup(theme.subscribe(() => setDark(theme.resolvedMode === 'dark')));`, `  let theme: ThemeController | undefined;
  const [dark, setDark] = createSignal(false);
  onMount(() => {
    const t = (theme = new ThemeController());
    setDark(t.resolvedMode === 'dark');
    onCleanup(t.subscribe(() => setDark(t.resolvedMode === 'dark')));
  });`)
  .replaceAll('theme.set(', 'theme?.set(')
  .replace('      <section id="template"><Dashboard /></section>\n', '');

/* ---------- Qwik: the page is plain markup; the script runs in the browser through useVisibleTask$. Beside it a field
   whose event changes the component's own state, as the frameworks guide shows it ---------- */
const qwikPage = (core: string) => `import { component$, useSignal, useVisibleTask$ } from '${core}';
import type { PmInput } from '@prismora/elements/input';

export default component$(() => {
  const name = useSignal('Ada');
  const field = useSignal<PmInput>();
  // eslint-disable-next-line qwik/no-use-visible-task
  useVisibleTask$(({ cleanup }) => {
    import('../demo');
    const el = field.value;
    const typed = () => { name.value = el?.value ?? ''; };
    el?.addEventListener('pm-input', typed);
    cleanup(() => el?.removeEventListener('pm-input', typed));
  });
  return <>
    <section id="qwik"><pm-input ref={field} label="Qwik name" value={name.value}></pm-input><p>Hello {name.value}</p></section>
    <div dangerouslySetInnerHTML={${JSON.stringify('')}.concat(MARKUP)} />
  </>;
});

const MARKUP = ${'`'}${'${'}MARKUP_PLACEHOLDER}${'`'};
`;

/** A Vite multi-page config: index.html plus the page `prismora add --write` created. */
const multiPage = (d: string, extra = '') => put(d, 'vite.config.ts', `import { defineConfig } from 'vite';${extra}\nexport default defineConfig({ build: { rollupOptions: { input: { main: 'index.html', dashboard: 'dashboard.html' } } } });\n`);

export const APPS: App[] = [
  {
    id: 'react', framework: 'react', create: 'npm create vite@latest react -- --template react-ts', addFramework: true, templateUrl: '/',
    build: 'npm run build', serve: { dir: 'dist' },
    write: (d) => { put(d, 'src/App.tsx', reactApp({})); blank(d, 'src/index.css', 'src/App.css'); },
  },
  {
    id: 'vue', framework: 'vue', create: 'npm create vite@latest vue -- --template vue-ts', addFramework: true, templateUrl: '/',
    build: 'npm run build', serve: { dir: 'dist' },
    write: (d) => { put(d, 'src/App.vue', vueApp({ dashboard: true })); blank(d, 'src/style.css'); },
  },
  {
    id: 'svelte', framework: 'svelte', create: 'npm create vite@latest svelte -- --template svelte-ts', addFramework: true, templateUrl: '/',
    build: 'npm run build', serve: { dir: 'dist' },
    write: (d) => { put(d, 'src/App.svelte', svelteApp({ dashboard: true })); blank(d, 'src/app.css'); },
  },
  {
    id: 'solid', framework: 'solid', create: 'npm create vite@latest solid -- --template solid-ts', addFramework: true, templateUrl: '/',
    build: 'npm run build', serve: { dir: 'dist' },
    write: (d) => { put(d, 'src/App.tsx', solidApp); blank(d, 'src/index.css', 'src/App.css'); },
  },
  {
    id: 'html', framework: 'html', create: 'npm create vite@latest html -- --template vanilla-ts', addFramework: true, templateUrl: '/dashboard.html',
    build: 'npm run build', serve: { dir: 'dist' },
    write: (d) => {
      const html = readFileSync(join(d, 'index.html'), 'utf8').replace(/<body>[\s\S]*<\/body>/, `<body>\n${vanillaMarkup}\n<script type="module" src="/src/main.ts"></script>\n</body>`);
      put(d, 'index.html', html);
      put(d, 'src/main.ts', vanillaScript(readFileSync(join(d, 'src/main.ts'), 'utf8').split('\n').filter((l) => /^import ['"]/.test(l)).join('\n') + '\n'));
      blank(d, 'src/style.css');
      // Vite builds only index.html unless told about other pages (the page `prismora add --write` created).
      multiPage(d);
    },
  },
  {
    id: 'sveltekit', framework: 'sveltekit', create: 'npx -y sv@latest create sveltekit --template minimal --types ts --no-add-ons --install npm', addFramework: true, templateUrl: '/dashboard',
    build: 'npm run build', serve: { cmd: 'npx vite preview --port $PORT --strictPort' },
    write: (d) => put(d, 'src/routes/+page.svelte', svelteApp({ dashboard: false })),
  },
  {
    id: 'next', framework: 'next', create: 'npx -y create-next-app@latest next --ts --app --no-tailwind --no-eslint --no-src-dir --import-alias "@/*" --use-npm --yes', addFramework: true, templateUrl: '/dashboard',
    build: 'npm run build', serve: { cmd: 'npx next start -p $PORT' },
    write: (d) => { put(d, 'app/page.tsx', reactApp({ next: true })); blank(d, 'app/globals.css', 'app/page.module.css'); },
  },
  {
    id: 'nuxt', framework: 'nuxt', create: 'npx -y nuxi@latest init nuxt --template minimal --packageManager npm --gitInit=false --no-modules --force', addFramework: true, templateUrl: '/dashboard',
    build: 'npm run build', serve: { cmd: 'PORT=$PORT node .output/server/index.mjs' },
    write: (d) => { put(d, 'app/app.vue', '<template>\n  <NuxtPage />\n</template>\n'); put(d, 'app/pages/index.vue', vueApp({ dashboard: false })); },
  },
  {
    // Fyrqo renders the markup on the server; one island registers the elements and wires them after it mounts.
    id: 'fyrqo', framework: 'fyrqo', create: 'bunx create-fyrqo@latest fyrqo --adapter static && cd fyrqo && bun install', addFramework: true, templateUrl: '/dashboard',
    build: 'bun run build', serve: { dir: 'dist/static' },
    write: (d) => {
      // The fixture includes both the dashboard and the controls demo. Measure them together (their scripts: 113.5 KB).
      // The limit for the styles is the one that init has set.
      const config = readFileSync(join(d, 'fyrqo.config.ts'), 'utf8');
      put(d, 'fyrqo.config.ts', config.replace('budgets: { ', 'budgets: { clientJs: 116, '));
      const [imports, body] = vanillaScript(['badge', 'button', 'dialog', 'icon', 'input', 'select', 'switch'].map((e) => `import '@prismora/elements/${e}';\n`).join('')).split(/(?=registerIcons\()/);
      mkdirSync(join(d, 'src/components'), { recursive: true });
      put(d, 'src/components/Wire.tsx', `'use island'\n${imports}import { onMount } from 'fyrqo';\n\nexport function Wire() {\n  onMount(() => {\n${body}  });\n  return null;\n}\n`);
      const markup = vanillaMarkup.replace(/<pm-switch id="notify" checked>/, '<pm-switch id="notify" checked={true}>').replace(/<span class="pm-spacer"><\/span>/, '<span class="pm-spacer" />');
      put(d, 'src/routes/+page.tsx', `import { Wire } from '../components/Wire.tsx';\n\nexport default function Home() {\n  return (\n    <>\n${markup}\n<Wire client:load />\n    </>\n  );\n}\n`);
    },
  },
  {
    id: 'astro', framework: 'astro', create: 'npm create astro@latest astro -- --template minimal --install --no-git --yes --skip-houston', addFramework: true, templateUrl: '/dashboard/',
    build: 'npm run build', serve: { dir: 'dist' },
    write: (d) => {
      const page = readFileSync(join(d, 'src/pages/index.astro'), 'utf8');
      put(d, 'src/pages/index.astro', page.replace(/<body>[\s\S]*<\/body>/, `<body>\n${vanillaMarkup}\n<script>\n${vanillaScript('')}</script>\n</body>`));
    },
  },
  {
    id: 'angular', framework: 'angular', create: 'npx -y @angular/cli@latest new angular --defaults --skip-git --ssr=false --style=css --ai-config=none', addFramework: true, templateUrl: '/',
    build: 'npm run build', serve: { dir: 'dist/angular/browser' },
    write: (d) => { put(d, 'src/app/app.ts', angularApp); rmSync(join(d, 'src/app/app.html'), { force: true }); rmSync(join(d, 'src/app/app.spec.ts'), { force: true }); },
  },
  {
    id: 'next-pages', framework: 'next', create: 'npx -y create-next-app@latest next-pages --ts --no-app --no-tailwind --no-eslint --no-src-dir --import-alias "@/*" --use-npm --yes --disable-git', addFramework: true, templateUrl: '/dashboard',
    build: 'npm run build', serve: { cmd: 'npx next start -p $PORT' },
    write: (d) => { put(d, 'pages/index.tsx', reactApp({ next: true })); blank(d, 'styles/globals.css', 'styles/Home.module.css'); },
  },
  {
    id: 'react-router', framework: 'react-router', create: 'npx -y create-react-router@latest react-router --yes --no-git-init --no-agent-skills --install', addFramework: true, templateUrl: '/dashboard',
    build: 'npm run build', serve: { cmd: 'PORT=$PORT npx react-router-serve ./build/server/index.js' },
    write: (d) => { put(d, 'app/routes/home.tsx', reactApp({ next: true })); blank(d, 'app/app.css'); },
  },
  {
    id: 'tanstack-start', framework: 'tanstack-start', create: 'npx -y @tanstack/cli@latest create tanstack-start --framework React --blank --package-manager npm --non-interactive --no-toolchain --no-git', addFramework: true, templateUrl: '/dashboard',
    build: 'npm run build', serve: { cmd: 'npx vite preview --port $PORT --strictPort' },
    write: (d) => {
      put(d, 'src/routes/index.tsx', `${reactApp({ next: true })}\nimport { createFileRoute } from '@tanstack/react-router';\nexport const Route = createFileRoute('/')({ component: App });\n`);
      blank(d, 'src/styles.css');
    },
  },
  {
    id: 'preact', framework: 'preact', create: 'npm create vite@latest preact -- --template preact-ts', addFramework: true, templateUrl: '/',
    build: 'npm run build', serve: { dir: 'dist' },
    write: (d) => { put(d, 'src/app.tsx', `${reactApp({})}export { App };\n`); blank(d, 'src/index.css', 'src/app.css'); },
  },
  {
    id: 'solid-start', framework: 'solid-start', create: 'npx -y create-solid@latest -p solid-start --solidstart --v2 --ts -t basic && rm -f solid-start/pnpm-lock.yaml', addFramework: true, templateUrl: '/dashboard',
    build: 'npm run build', serve: { cmd: 'PORT=$PORT node .output/server/index.mjs' },
    write: (d) => { put(d, 'src/routes/index.tsx', solidStartApp); blank(d, 'src/app.css'); },
  },
  {
    id: 'qwik', framework: 'qwik', create: 'npm create qwik@latest empty qwik -- --installDeps', addFramework: true, templateUrl: '/dashboard/',
    // Without a deployment adapter, `qwik build` builds the client; the preview server needs build.preview as well.
    build: 'npm run build && npm run build.preview', serve: { cmd: 'npx vite preview --port $PORT --strictPort' },
    write: (d) => {
      const core = existsSync(join(d, 'node_modules/@qwik.dev/core')) ? '@qwik.dev/core' : '@builder.io/qwik';
      put(d, 'src/routes/index.tsx', qwikPage(core).replace('${MARKUP_PLACEHOLDER}', vanillaMarkup.replaceAll('`', '\\`')));
      put(d, 'src/demo.ts', vanillaScript("import '@prismora/elements/define';\n"));
      blank(d, 'src/global.css');
    },
  },
  {
    id: 'lit', framework: 'lit', create: 'npm create vite@latest lit -- --template lit-ts', addFramework: true, templateUrl: '/dashboard.html',
    build: 'npm run build', serve: { dir: 'dist' },
    write: (d) => {
      // A Lit component that renders Prismora elements in its shadow root, next to the shared light-DOM contract.
      put(d, 'src/my-element.ts', readFileSync(join(d, 'src/my-element.ts'), 'utf8').split('\n').filter((l) => /^import ['"]/.test(l)).join('\n') + `
import { LitElement, html } from 'lit';
import { customElement, state } from 'lit/decorators.js';

@customElement('my-element')
export class MyElement extends LitElement {
  @state() private count = 0;
  render() {
    return html\`<pm-card><pm-button id="lit-btn" variant="soft" @click=\${() => this.count++}>Lit clicks \${this.count}</pm-button></pm-card>\`;
  }
}
`);
      const html = readFileSync(join(d, 'index.html'), 'utf8').replace(/<body>[\s\S]*<\/body>/, `<body>\n${vanillaMarkup}\n<my-element></my-element>\n<script type="module" src="/src/main.ts"></script>\n</body>`);
      put(d, 'index.html', html);
      put(d, 'src/main.ts', vanillaScript("import './my-element';\n"));
      blank(d, 'src/index.css');
      multiPage(d);
    },
  },
];
