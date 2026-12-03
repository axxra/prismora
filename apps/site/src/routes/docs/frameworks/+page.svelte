<script lang="ts">
  import Code from '$lib/components/Code.svelte';
</script>

<svelte:head><title>Frameworks — Prismora</title></svelte:head>

<h1>Frameworks</h1>
<p class="lead">Prismora is plain CSS plus standard custom elements, so it runs anywhere HTML runs. Wrappers are generated from <code>components.json</code> and verified against real React, Vue and Solid builds in CI-style browser tests.</p>
<p>Every wrapper registers only its own element, so bundles contain only the components you import. Load <code>@prismora/css/foundation.css</code> once for tokens and the theme; component CSS travels with each component.</p>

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
<p>Wrappers are marked <code>'use client'</code> and register elements lazily on the client, so they are safe in Server Components trees.</p>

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
import { PRISMORA_FORMS, PRISMORA_SCHEMAS } from '@prismora/angular';

@Component({
  standalone: true,
  imports: [FormsModule, ...PRISMORA_FORMS],
  schemas: PRISMORA_SCHEMAS,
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
