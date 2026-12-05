<script lang="ts">
  import Code from '#lib/components/Code.svelte';
</script>



<h1>Frameworks</h1>
<p class="lead">Prismora is plain CSS plus standard custom elements, so it runs anywhere HTML runs. Wrappers are generated from <code>components.json</code> and verified against real React, Vue and Solid builds in CI-style browser tests.</p>
<p>Every wrapper registers only its own element, so bundles contain only the components you import. Load <code>@prismora/css/foundation.css</code> once for tokens and the theme; component CSS travels with each component.</p>

<h2>Reference apps</h2>
<p><code>npx @prismora/cli init</code> sets up any of these for you. Each folder in the repository is a complete, working app with the same page in a different framework, built and browser-tested in CI. Copy one to see exactly where each file goes.</p>
<table>
  <thead><tr><th>Framework</th><th>Reference app</th><th>Components</th></tr></thead>
  <tbody>
    {#each [
      ['React 19 + Vite', 'react-vite', '@prismora/react'], ['Next.js (App Router)', 'nextjs', '@prismora/react'],
      ['Vue 3 + Vite', 'vue-vite', '@prismora/vue'], ['Nuxt 4', 'nuxt', '@prismora/vue'],
      ['SvelteKit', 'sveltekit', '@prismora/svelte'], ['Solid + Vite', 'solid-vite', 'elements + @prismora/solid'],
      ['Angular', 'angular', 'elements + @prismora/angular'], ['Astro', 'astro', 'elements'], ['Plain HTML', 'html', 'standalone build'],
    ] as [name, dir, pkg]}
      <tr><td>{name}</td><td><a href="https://github.com/axxra/prismora/tree/main/examples/{dir}"><code>examples/{dir}</code></a></td><td><code>{pkg}</code></td></tr>
    {/each}
  </tbody>
</table>

<h2>What <code>prismora init</code> sets up</h2>
<p>Each of these is created with the framework's own starter, set up with <code>prismora init</code>, given a generated page with <code>prismora add dashboard --write</code>, built for production and driven in Chrome (inputs, switches, selects, dialogs, toasts, icons, dark mode kept after reload). The test lives in <code>tools/test-apps.ts</code>.</p>
<table>
  <thead><tr><th>Framework</th><th>What init changes</th></tr></thead>
  <tbody>
    {#each [
      ['Next.js App Router', 'app/layout.tsx: styles, no-flash script, suppressHydrationWarning'],
      ['Next.js Pages Router', 'pages/_app.tsx: styles; pages/_document.tsx: no-flash script'],
      ['React Router 7 / Remix', 'app/root.tsx: styles and no-flash script; add --write also registers the route in app/routes.ts'],
      ['TanStack Start', 'src/routes/__root.tsx: styles and no-flash script; add --write writes a file route'],
      ['React + Vite, Preact + Vite', 'src/main.tsx: styles; index.html: no-flash script (Preact uses @prismora/react through preact/compat)'],
      ['Vue + Vite, Nuxt', 'styles, custom-element config, no-flash script'],
      ['Svelte + Vite, SvelteKit', 'styles in the entry or root layout; no-flash script in index.html / app.html'],
      ['Solid + Vite (Solid 1 and 2), SolidStart', 'styles; elements registered in the browser entry; no-flash script'],
      ['Angular', 'styles and no-flash script; CUSTOM_ELEMENTS_SCHEMA in components'],
      ['Astro, Qwik, Lit, plain HTML', 'styles, elements and the no-flash script in the layout, root or index.html'],
    ] as [name, what]}
      <tr><td>{name}</td><td>{what}</td></tr>
    {/each}
  </tbody>
</table>

<h2>React 19 / Next.js</h2>
<Code code={`import '@prismora/css/foundation.css';
import { Button, Input, Switch, toast } from '@prismora/react';

export function Profile() {
  const [name, setName] = useState('');
  return (
    <>
      <Input label="Name" value={name} onPmInput={(e) => setName(e.target.value)} />
      <Switch onPmChange={(e) => console.log(e.detail.checked)}>Public profile</Switch>
      <Button tone="success" onClick={() => toast({ title: 'Saved', tone: 'success' })}>Save</Button>
    </>
  );
}`} />
<p>Wrappers are marked <code>'use client'</code> and register elements lazily on the client, so they are safe in Server Components trees. React 19 or later is required: it passes arrays and objects to custom elements as properties.</p>
<p>In Next.js, load the CSS and the no-flash script in the root layout. <code>suppressHydrationWarning</code> is needed because the script sets attributes on <code>&lt;html&gt;</code> before React hydrates:</p>
<Code code={`// app/layout.tsx
import '@prismora/css/foundation.css';
import './prismora.theme.css';
import { noFlashScript } from '@prismora/theme';

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: noFlashScript }} /></head>
      <body>{children}</body>
    </html>
  );
}`} />

<p>With the Pages Router, global CSS can only be imported in <code>pages/_app.tsx</code>, and the no-flash script goes in <code>pages/_document.tsx</code>:</p>
<Code code={`// pages/_document.tsx
import { Html, Head, Main, NextScript } from 'next/document';
import { noFlashScript } from '@prismora/theme';

export default function Document() {
  return (
    <Html lang="en" suppressHydrationWarning>
      <Head><script dangerouslySetInnerHTML={{ __html: noFlashScript }} /></Head>
      <body><Main /><NextScript /></body>
    </Html>
  );
}`} />
<p>React Router 7 (and Remix) and TanStack Start work the same way: import the CSS at the top of <code>app/root.tsx</code> or <code>src/routes/__root.tsx</code> and put the script first in <code>&lt;head&gt;</code>. Preact apps use <code>@prismora/react</code> through <code>preact/compat</code>, which the Preact Vite preset sets up.</p>

<h2>Vue 3 / Nuxt</h2>
<Code code={`// vite.config.ts
vue({ template: { compilerOptions: { isCustomElement: (t) => t.startsWith('pm-') } } })

<!-- Component.vue -->
<script setup>
import { Input, Switch } from '@prismora/vue';
const name = ref(''); const pub = ref(false);
<\/script>
<template>
  <Input label="Name" v-model="name" />
  <Switch v-model="pub">Public profile</Switch>
</template>`} />

<p>In Nuxt, everything goes in <code>nuxt.config.ts</code>:</p>
<Code code={`import { noFlashScript } from '@prismora/theme';

export default defineNuxtConfig({
  css: ['@prismora/css/foundation.css', '~/assets/css/prismora.theme.css'],
  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } },
  app: { head: { script: [{ innerHTML: noFlashScript, tagPosition: 'head' }] } },
});`} />

<h2>Svelte 5 / SvelteKit</h2>
<Code code={`<script>
  import '@prismora/css/foundation.css';
  import { Input, Switch } from '@prismora/svelte';
  let name = $state(''); let pub = $state(false);
<\/script>

<Input label="Name" bind:value={name} />
<Switch bind:checked={pub}>Public profile</Switch>`} />
<p>Named slots are snippet props (Svelte 5 does not forward <code>slot="…"</code> to custom elements through components):</p>
<Code code={`<Card heading="Team plan">
  <p>Everything in Pro.</p>
  {#snippet footer()}
    <Button>Upgrade</Button>
  {/snippet}
</Card>`} />
<p>Wrappers are SSR-safe: elements register in the browser only. This documentation site is a static SvelteKit build that uses Prismora throughout.</p>

<h2>Solid</h2>
<Code code={`import '@prismora/css/foundation.css';
import type {} from '@prismora/solid';  // JSX typings for <pm-*>
import '@prismora/elements/input';      // register only what you use

<pm-input label="Name" prop:value={name()} onPm-input={(e) => setName(e.target.value)} />`} />

<p>Solid 1 and Solid 2 are both typed. In SolidStart, register the elements in <code>src/entry-client.tsx</code> (they need a browser) and put <code>&lt;script innerHTML={'{'}noFlashScript{'}'} /&gt;</code> in the document in <code>src/entry-server.tsx</code>.</p>

<h2>Angular</h2>
<Code code={`import '@prismora/css/foundation.css';
import '@prismora/elements/input';   // register the elements you use
import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PRISMORA_FORMS } from '@prismora/angular';

@Component({
  standalone: true,
  imports: [FormsModule, ...PRISMORA_FORMS],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: \`<pm-input label="Name" [(ngModel)]="name"></pm-input>\`,
})`} />
<p>A new Angular project allows 1&nbsp;MB for its first bundle, and every element at once is larger than that. So <code>prismora init</code> ends <code>src/main.ts</code> with <code>void import('@prismora/elements/define')</code>, which loads the elements in a chunk of their own after the app starts. For the smallest app, replace that line with one import per element you use, as above.</p>

<h2>Astro, Qwik, Lit, plain HTML, Bun</h2>
<Code code={`---
import '@prismora/css/foundation.css';
---
<pm-button variant="soft">Works in Astro</pm-button>
<script>import '@prismora/elements/button';<\/script>`} />
<p>In Qwik, import <code>@prismora/elements/define</code> (or single elements) inside a <code>useVisibleTask$</code> in <code>src/root.tsx</code> so they load in the browser. Inside Lit components, Prismora elements work in the shadow root as they are; they bring their own styles and read the theme tokens, which inherit through shadow roots.</p>
<p>Without a bundler, use the standalone build, which registers everything: <code>&lt;script type="module" src="…/prismora.standalone.js"&gt;</code> with <code>prismora.css</code>.</p>

<h2>Tailwind CSS v4</h2>
<Code code={`@import 'tailwindcss';
@import '@prismora/css';
@import './prismora.tailwind.css'; /* exported from the generator */

<div class="bg-accent-soft text-accent-text rounded-lg shadow-2">…</div>`} />
