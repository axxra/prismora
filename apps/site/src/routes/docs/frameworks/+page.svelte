<script lang="ts">
  import Code from '$lib/components/Code.svelte';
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

<pm-input label="Name" prop:value={name()} on:pm-input={(e) => setName(e.target.value)} />`} />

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

<h2>Astro, Qwik, plain HTML, Bun</h2>
<Code code={`---
import '@prismora/css/foundation.css';
---
<pm-button variant="soft">Works in Astro</pm-button>
<script>import '@prismora/elements/button';<\/script>`} />
<p>Without a bundler, use the standalone build, which registers everything: <code>&lt;script type="module" src="…/prismora.standalone.js"&gt;</code> with <code>prismora.css</code>.</p>

<h2>Tailwind CSS v4</h2>
<Code code={`@import 'tailwindcss';
@import '@prismora/css';
@import './prismora.tailwind.css'; /* exported from the generator */

<div class="bg-accent-soft text-accent-text rounded-lg shadow-2">…</div>`} />
