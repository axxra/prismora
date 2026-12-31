import { REPO_URL } from '@prismora/elements/version'
import { each } from '#lib/reactive.ts'
import { Code } from '#lib/components/Code.tsx'
import SUPPORT from '../../../../../../frameworks.json'

export default function FrameworksPage() {
  // frameworks.json is where the versions are tested (tests/framework-versions.test.ts) and where the wrappers take
    // their peer ranges, so this table cannot claim a version that is not tested.
    const versions = SUPPORT.frameworks.map((f) => ({
      name: f.name,
      with: 'wrapper' in f && f.wrapper ? f.wrapper : 'uses' in f ? f.uses : '',
      oldest: 'peer' in f && f.peer ? f.peer.replace(/^>=/, '') : f.variants[0]?.label,
      tested: f.variants.map((v) => v.label.replace(/^latest\b/, 'newest')).join(' · '),
      note: f.note,
    }));
  return (
    <><h1>Frameworks</h1>
<p class="pm-lead">Prismora is plain CSS plus standard custom elements, so it runs anywhere HTML runs. Wrappers are generated from{' '}<code>components.json</code>{' '}and verified against real builds of every supported framework version in CI (see{' '}<a href="#supported-versions">Supported versions</a>).</p>
<p>Every wrapper registers only its own element, so bundles contain only the components you import. Load <code>@prismora/elements/css/foundation.css</code> once for the default theme. With a complete generated theme, use <a href="/docs/theming#stylesheets">the theme-free foundation</a> and then your theme CSS. Each component carries its own styles. A class that you write yourself, such as <code>pm-card</code>, <a href="/docs/theming#stylesheets">needs its sheet</a>.</p>
<h2 id="supported-versions">Supported versions</h2>
<p>Every framework is tested on its oldest supported release and on the newest release of each supported major: CI builds the reference app against the published packages for each version and drives it in a browser. The newest releases are fetched from npm when the test runs, and the test runs every day, so a new framework release is checked the day it comes out.</p>
<table class="pm-table"><thead><tr><th>Framework</th><th>With</th><th>Oldest supported</th><th>Tested on</th><th>Notes</th></tr></thead>
<tbody>{each(versions, (v) => (<><tr><td>{v.name}</td><td><code>{v.with}</code></td><td>{v.oldest}</td><td>{v.tested}</td><td>{v.note}</td></tr></>))}</tbody></table>
<h2 id="reference-apps">Reference apps</h2>
<p><code>npx @prismora/cli init</code>{' '}sets up any of these for you. Each folder in the repository is a complete, working app with the same page in a different framework, built and browser-tested in CI. Copy one to see exactly where each file goes.</p>
<table class="pm-table"><thead><tr><th>Framework</th><th>Reference app</th><th>Components</th></tr></thead>
<tbody>{each([
      ['Fyrqo', 'fyrqo', 'elements'], ['React + Vite', 'react-vite', '@prismora/elements/react'], ['Next.js (App Router)', 'nextjs', '@prismora/elements/react'],
      ['Vue 3 + Vite', 'vue-vite', '@prismora/elements/vue'], ['Nuxt 4', 'nuxt', '@prismora/elements/vue'],
      ['SvelteKit', 'sveltekit', '@prismora/elements/svelte'], ['Solid + Vite', 'solid-vite', 'elements + @prismora/elements/solid'],
      ['Angular', 'angular', 'elements + @prismora/elements/angular'], ['Astro', 'astro', 'elements'], ['Plain HTML', 'html', 'standalone build'],
    ], ([name, dir, pkg]) => (<><tr><td>{name}</td><td><a href={`${REPO_URL}/tree/main/examples/${dir}`}><code>examples/{dir}</code></a></td><td><code>{pkg}</code></td></tr></>))}</tbody></table>
<h2 id="what-prismora-init-sets-up">What{' '}<code>prismora init</code>{' '}sets up</h2>
<p>Each of these is created with the framework's own starter, set up with{' '}<code>prismora init</code>, given a generated page with{' '}<code>prismora add dashboard --write</code>, built for production and driven in Chrome (inputs, switches, selects, dialogs, toasts, icons, dark mode kept after reload). The test lives in{' '}<code>tools/test-apps.ts</code>.</p>
<table class="pm-table"><thead><tr><th>Framework</th><th>What init changes</th></tr></thead>
<tbody>{each([
      ['Fyrqo', 'src/routes/+layout.tsx: styles; fyrqo.config.ts: no-flash script in app.head, room for the styles in budgets'],
      ['Next.js App Router', 'app/layout.tsx: styles, no-flash script, suppressHydrationWarning'],
      ['Next.js Pages Router', 'pages/_app.tsx: styles; pages/_document.tsx: no-flash script'],
      ['React Router 7 / Remix', 'app/root.tsx: styles and no-flash script; add --write also registers the route in app/routes.ts'],
      ['TanStack Start', 'src/routes/__root.tsx: styles and no-flash script; add --write writes a file route'],
      ['React + Vite, Preact + Vite', 'src/main.tsx: styles; index.html: no-flash script (Preact uses @prismora/elements/react through preact/compat)'],
      ['Vue + Vite, Nuxt', 'styles, custom-element config, no-flash script'],
      ['Svelte + Vite, SvelteKit', 'styles in the entry or root layout; no-flash script in index.html / app.html'],
      ['Solid + Vite (Solid 1 and 2), SolidStart', 'styles; elements registered in the browser entry; no-flash script'],
      ['Angular', 'styles and no-flash script; CUSTOM_ELEMENTS_SCHEMA in components'],
      ['Astro, Qwik, Lit, plain HTML', 'styles, elements and the no-flash script in the layout, root or index.html'],
    ], ([name, what]) => (<><tr><td>{name}</td><td>{what}</td></tr></>))}</tbody></table>
<h2 id="fyrqo">Fyrqo</h2>
<p><a href="https://www.fyrqo.com" rel="noopener">Fyrqo</a>{' '}renders TSX on the server and ships JavaScript only for islands, so Prismora's CSS classes cost nothing and the elements load only where an island uses them.{' '}<code>prismora init</code>{' '}puts the styles in the root layout and the no-flash script in{' '}<code>app.head</code>. A build stops at 20 KB of CSS, and the foundation, a font and a theme are 22, so it also sets a limit with room for your pages.</p>
<p>With the stock strict preset, <code>prismora init</code> adds two Trusted Types policies: <code>lit-html</code> draws the elements, and <code>prismora</code> is for the text editors. If you manage your own CSP, allow both alongside your existing policy names (<a href="/docs/troubleshooting#trusted-types">Trusted Types</a>). Check the controls in a production build with the headers applied.</p>
<Code code={`// fyrqo.config.ts
import { defineConfig } from 'fyrqo/config';
import { securityHeaders } from 'fyrqo/plugins';
import { noFlashScript } from '@prismora/elements/theme';
export default defineConfig({
  plugins: [securityHeaders({ preset: 'strict', csp: { 'trusted-types': ['fyrqo', 'lit-html', 'prismora'] } })],
  app: { head: \`<script id="pm-no-flash" data-prismora>\${noFlashScript}<\/script>\` },
  budgets: { css: 28 },
});

// src/components/Save.tsx
'use island'
import '@prismora/elements/button';
import { toast } from '@prismora/elements/toast';

export function Save() {
  return <pm-button onClick={() => toast({ title: 'Saved', tone: 'success' })}>Save</pm-button>;
}`} />
<p>Static parts need no island. Use <code>&lt;a class="pm-button" data-variant="solid" href="/docs"&gt;</code> or <code>&lt;article class="pm-card"&gt;</code> for plain HTML with Prismora’s classes. For styled shadow controls before JavaScript, see <a href="/docs/ssr#fyrqo">Fyrqo static rendering and hydration</a>.</p>
<h3 id="fyrqo-typed-elements">Typed custom elements</h3>
<p>To let Fyrqo register individual tags, add <code>elements</code> to the app config. Remove any eager import of the same control after checking its other uses. Run <code>bunx fyrqo sync</code> and include <code>.fyrqo/types</code> in the project’s TypeScript configuration. Fyrqo reads the package’s Custom Elements Manifest and generates JSX types for the configured tags.</p>
<Code file="fyrqo.config.ts" code={`import { defineConfig } from 'fyrqo/config'

export default defineConfig({
  elements: {
    'pm-progress': '@prismora/elements/progress',
    'pm-command': { load: '@prismora/elements/command', when: 'idle' },
  },
})`} />
<p>In HTML, the browser parses quoted attributes and the element converts their values.</p>
<Code lang="markup" code={`<pm-progress label="Upload" value="40" max="100"></pm-progress>
<pm-command min-chars="2" debounce="150"></pm-command>`} />
<p>In typed JSX, pass numbers in braces. Keep the attribute name <code>min-chars</code> on the custom element. The DOM property is <code>minChars</code>.</p>
<Code file="src/routes/+page.tsx" code={`export default function Page() {
  return <>
    <pm-progress label="Upload" value={40} max={100} />
    <pm-command min-chars={2} debounce={150} />
  </>
}`} />
<p>Use <a href="/docs/cli#import-audit">the import audit</a> to check ownership on direct page loads. For localizable attributes and application props, see <a href="/docs/localization#extraction">extract application text</a>.</p>
<h2 id="react-next-js">React / Next.js</h2>
<Code code={`import '@prismora/elements/css/foundation.css';
import { Button, Input, Switch, toast } from '@prismora/elements/react';
import { useState } from 'react';

export function Profile() {
  const [name, setName] = useState('');
  return (
    <>
      <Input label="Name" value={name} onPmInput={(e) => setName(e.detail.value)} />
      <Switch onPmChange={(e) => console.log(e.detail.checked)}>Public profile</Switch>
      <Button tone="success" onClick={() => toast({ title: 'Saved', tone: 'success' })}>Save</Button>
    </>
  );
}`} />
<p>Wrappers are marked{' '}<code>'use client'</code>{' '}and are safe in Server Components trees. Each imports its element, so your bundle has the elements you use, and a page is drawn once, with its elements finished. The editors, the chart and the data table are larger: they are loaded when the first of them is on the page, and hold their place until then. In a page that comes from your server, the elements start when React has taken it over. A server of a worker or edge platform needs nothing of the browser for it: there the wrappers write the tags and leave the elements out. React 18.2 or later: the wrappers set arrays and objects on the element as properties and listen to its events themselves, so React 18 and 19 behave the same.</p>
<p>A value that you give without a handler is where the element starts. What a person then opens, ticks or types stays until you give another value:{' '}<code>{'<Collapsible open={false}>'}</code>{' '}can be opened. When your state holds the value, listen to the element, as above. A field then works as React's own: after each{' '}<code>onPmInput</code>{' '}or{' '}<code>onPmChange</code>{' '}that you handle it shows your state again, and what your handler did not take is gone. To give a field a start and leave the rest to it, write{' '}<code>defaultValue</code>{' '}or{' '}<code>defaultChecked</code>. A form reset goes back to that.</p>
<p>In Next.js, load the CSS and the no-flash script in the root layout.{' '}<code>suppressHydrationWarning</code>{' '}is needed because the script sets attributes on{' '}<code>&lt;html&gt;</code>{' '}before React hydrates:</p>
<Code code={`// app/layout.tsx
import '@prismora/elements/css/foundation-core.css';
import './prismora.theme.css';
import { noFlashScript } from '@prismora/elements/theme';
import type { ReactNode } from 'react';

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head><script dangerouslySetInnerHTML={{ __html: noFlashScript }} /></head>
      <body>{children}</body>
    </html>
  );
}`} />
<p>With the Pages Router, global CSS can only be imported in{' '}<code>pages/_app.tsx</code>, and the no-flash script goes in{' '}<code>pages/_document.tsx</code>:</p>
<Code code={`// pages/_document.tsx
import { Html, Head, Main, NextScript } from 'next/document';
import { noFlashScript } from '@prismora/elements/theme';

export default function Document() {
  return (
    <Html lang="en" suppressHydrationWarning>
      <Head><script dangerouslySetInnerHTML={{ __html: noFlashScript }} /></Head>
      <body><Main /><NextScript /></body>
    </Html>
  );
}`} />
<p>React Router 7 (and Remix) and TanStack Start work the same way: import the CSS at the top of{' '}<code>app/root.tsx</code>{' '}or{' '}<code>src/routes/__root.tsx</code>{' '}and put the script first in{' '}<code>&lt;head&gt;</code>. Preact apps use{' '}<code>@prismora/elements/react</code>{' '}through{' '}<code>preact/compat</code>, which the Preact Vite preset sets up.</p>
<h2 id="vue-3-nuxt">Vue 3 / Nuxt</h2>
<Code code={`// vite.config.ts
vue({ template: { compilerOptions: { isCustomElement: (t) => t.startsWith('pm-') } } })

<!-- Component.vue -->
<script setup>
import '@prismora/elements/css/foundation.css';
import { Input, Switch } from '@prismora/elements/vue';
import { ref } from 'vue';
const name = ref(''); const pub = ref(false);
<\/script>
<template>
  <Input label="Name" v-model="name" />
  <Switch v-model="pub">Public profile</Switch>
</template>`} />
<p>In Nuxt, everything goes in{' '}<code>nuxt.config.ts</code>:</p>
<Code code={`import { noFlashScript } from '@prismora/elements/theme';

export default defineNuxtConfig({
  css: ['@prismora/elements/css/foundation-core.css', '~/assets/css/prismora.theme.css'],
  vue: { compilerOptions: { isCustomElement: (tag) => tag.startsWith('pm-') } },
  app: { head: { script: [{ innerHTML: noFlashScript, tagPosition: 'head' }] } },
});`} />
<h2 id="svelte-5-sveltekit">Svelte 5 / SvelteKit</h2>
<Code code={`<script>
  import '@prismora/elements/css/foundation.css';
  import { Input, Switch } from '@prismora/elements/svelte';
  let name = $state(''); let pub = $state(false);
<\/script>

<Input label="Name" bind:value={name} />
<Switch bind:checked={pub}>Public profile</Switch>`} />
<p>Named slots are snippet props (Svelte 5 does not forward{' '}<code>slot="…"</code>{' '}to custom elements through components):</p>
<Code code={`<Card heading="Team plan">
  <p>Everything in Pro.</p>
  {#snippet footer()}
    <Button>Upgrade</Button>
  {/snippet}
</Card>`} />
<p>The Svelte wrappers render on the server and register custom elements in the browser.</p>
<h2 id="typed-events">Typed events</h2>
<p>Every element declares the events it fires with the type of each detail, and its{' '}<code>addEventListener</code>{' '}
  and{' '}<code>removeEventListener</code>{' '}know them: no cast to{' '}<code>CustomEvent</code>. The DOM's own events
  and any other name work as before.</p>
<p>Tools that type the tags in your markup read{' '}<code>@prismora/elements/custom-elements.json</code>, the standard manifest. It has the type of
  every event (<code>{'CustomEvent<KanbanMove>'}</code>) and, in{' '}<code>type.references</code>, the package that exports each name in it.</p>
<Code code={`const view = document.querySelector('pm-segmented')!;
view.addEventListener('pm-change', (e) => show(e.detail.value));   // e: CustomEvent<{ value: string }>

const menu = document.querySelector('pm-menu')!;
menu.addEventListener('pm-select', (e) => e.detail.item.focus());  // item: HTMLElement`} />
<p>Every{' '}<code>pm-*</code>{' '}event bubbles, as the browser's own{' '}<code>change</code>{' '}does: a field in a tab panel passes its{' '}
  <code>pm-change</code>{' '}on to the tabs. In React, Vue and Svelte the handler of a wrapper is called for the events of its own
  element. On a plain tag, as in HTML, Solid and Angular, ask for that yourself:{' '}<code>{'if (e.target === e.currentTarget)'}</code>.
  Only{' '}<code>pm-load</code>{' '}and{' '}<code>pm-error</code>{' '}of a picture stay on it, as those of an{' '}<code>&lt;img&gt;</code>{' '}do.</p>
<p>Some events are questions: a tab that is about to close, an accordion item that is about to open. They come before the change, their
  {' '}<code>event.cancelable</code>{' '}is{' '}<code>true</code>, and the text on the page of the element says so. Call{' '}<code>event.preventDefault()</code>{' '}in the
  handler, before any{' '}<code>await</code>, and everything stays as it was. The others report what has happened.</p>
<h2 id="element-methods">Methods of an element</h2>
<p>A dialog that opens from your code, the focus in the first wrong field: these are methods of the element, and each framework has its way to it.</p>
<Code code={`// React
const dialog = useRef<PmDialog>(null);
<Dialog ref={dialog} heading="Delete project?" />
dialog.current?.show();

// Vue: $el is the element of a component
const dialog = useTemplateRef('dialog');
<Dialog ref="dialog" heading="Delete project?" />
dialog.value?.$el.show();

// Svelte
let dialog = $state<PmDialog>();
<Dialog bind:ref={dialog} heading="Delete project?" />
dialog?.show();`} />
<h2 id="typed-table-rows">Typed table rows</h2>
<p><code>&lt;pm-table&gt;</code>{' '}and{' '}<code>&lt;pm-data-table&gt;</code>{' '}are generic in their row, and so are their React and
  Svelte wrappers: the row type comes from{' '}<code>rows</code>, and the columns' callbacks, the events and the ref all
  speak of it. A field that is not in the row does not compile.</p>
<Code code={`type Order = { id: string; total: number };   // an interface works too

<DataTable
  rows={orders}                                              // Order[]
  columns={[{ key: 'total', label: 'Total', format: (_value, row) => row.total.toFixed(2) }]}
  onPmRowClick={(e) => open(e.detail.row.id)}                // row: Order
/>

// React: the row type can be given, and types the ref and the props
const table = useRef<PmDataTable<Order>>(null);
<DataTable<Order> ref={table} rows={orders} columns={columns} />
const props: DataTableProps<Order> = { rows: orders };`} />
<p>In Vue a component cannot take the row type from its props in a render function, so{' '}<code>Table</code>{' '}and{' '}
<code>DataTable</code>{' '}take any row, and{' '}<code>tableOf&lt;Row&gt;()</code>{' '}and{' '}<code>dataTableOf&lt;Row&gt;()</code>{' '}give the
  same component typed for one:</p>
<Code code={`import { dataTableOf } from '@prismora/elements/vue';

const Orders = dataTableOf<Order>();   // the same component as DataTable; nothing more is loaded
// <Orders :rows="orders" :columns="columns" @pm-row-click="(e) => open(e.detail.row.id)" />`} />
<p>Without rows or a row type a row is a plain record: any key, values of type{' '}<code>unknown</code>.</p>
<h2 id="solid">Solid</h2>
<Code code={`import '@prismora/elements/css/foundation.css';
import type {} from '@prismora/elements/solid';  // JSX typings for <pm-*>
import '@prismora/elements/input';      // register only what you use
import { createSignal } from 'solid-js';

export function Profile() {
  const [name, setName] = createSignal('');
  return <pm-input label="Name" prop:value={name()} onPm-input={(e) => setName(e.detail.value)} />;
}`} />
<p>Solid 1 and Solid 2 are both typed. In SolidStart, register the elements in{' '}<code>src/entry-client.tsx</code>{' '}(they need a browser) and put{' '}<code>&lt;script innerHTML={'{'}noFlashScript{'}'}{' '}/&gt;</code>{' '}in the document in{' '}<code>src/entry-server.tsx</code>.</p>
<h2 id="angular">Angular</h2>
<Code code={`/* src/styles.css */
@import '@prismora/elements/css/foundation.css';`} />
<p>Style sheets go into the global stylesheet. <code>prismora add landing --write</code> adds the ones its page needs there.</p>
<Code code={`import '@prismora/elements/input';   // register the elements you use
import { CUSTOM_ELEMENTS_SCHEMA, Component } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { PRISMORA_FORMS } from '@prismora/elements/angular';

@Component({
  selector: 'app-profile',
  standalone: true,
  imports: [FormsModule, ...PRISMORA_FORMS],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: \`<pm-input label="Name" [(ngModel)]="name"></pm-input>\`,
})
export class Profile {
  name = '';
}`} />
<p>A new Angular project allows 1&nbsp;MB for its first bundle, and every element at once is larger than that. So{' '}<code>prismora init</code>{' '}ends{' '}<code>src/main.ts</code>{' '}with{' '}<code>void import('@prismora/elements/define')</code>, which loads the elements in a chunk of their own after the app starts. For the smallest app, replace that line with one import per element you use, as above.</p>
<p>It works with{' '}<code>[(ngModel)]</code>,{' '}<code>[formControl]</code>,{' '}<code>formControlName</code>{' '}and the{' '}<code>[formField]</code>{' '}of Signal Forms (Angular 22):</p>
<Code code={`import '@prismora/elements/checkbox';
import '@prismora/elements/input';
import { CUSTOM_ELEMENTS_SCHEMA, Component, signal } from '@angular/core';
import { FormField, form } from '@angular/forms/signals';
import { PRISMORA_FORMS } from '@prismora/elements/angular';

@Component({
  selector: 'app-profile',
  imports: [FormField, ...PRISMORA_FORMS],
  schemas: [CUSTOM_ELEMENTS_SCHEMA],
  template: \`
    <pm-input label="Name" required [formField]="profile.name"></pm-input>
    <pm-checkbox required [formField]="profile.terms">I accept the terms</pm-checkbox>\`,
})
export class Profile {
  profile = form(signal({ name: '', terms: false }));
}`} />
<p>The form knows what each element says of its value: a box that has to be ticked, a number over its{' '}<code>max</code>, half a phone number.{' '}<code>control.errors</code>{' '}then has{' '}<code>required</code>,{' '}<code>min</code>{' '}or{' '}<code>max</code>, as with a native field, or the name of the problem in{' '}<a href="https://developer.mozilla.org/docs/Web/API/ValidityState"><code>ValidityState</code></a>{' '}with the element’s message, such as{' '}<code>typeMismatch</code>. Your own text in{' '}<code>error</code>{' '}is shown under the field and does not make the form invalid.</p>
<p><code>PRISMORA_FORMS</code>{' '}also makes{' '}<code>[readonly]="locked"</code>{' '}work. Angular renames that binding to the native{' '}<code>readOnly</code>, which the elements do not have. In a component without it, write{' '}<code>[attr.readonly]="locked ? '' : null"</code>.</p>
<h2 id="astro-qwik-lit-plain-html-bun">Astro, Qwik, Lit, plain HTML, Bun</h2>
<Code code={`---
import '@prismora/elements/css/foundation.css';
---
<pm-button variant="soft">Works in Astro</pm-button>
<script>import '@prismora/elements/button';<\/script>`} />
<p>In Qwik, import{' '}<code>@prismora/elements/define</code>{' '}(or single elements) inside a{' '}<code>useVisibleTask$</code>{' '}in{' '}<code>src/root.tsx</code>{' '}so they load in the browser. A handler such as{' '}<code>onPm-input$</code>{' '}is never called: Qwik writes a dash in the name of an event as a capital letter, and listens for{' '}<code>pmInput</code>. Listen on the element for its{' '}<code>pm-*</code>{' '}events; the browser's own (<code>onClick$</code>) work as always.</p>
<Code lang="js" code={`import { component$, useSignal, useVisibleTask$ } from '@builder.io/qwik';
import type { PmInput } from '@prismora/elements/input';

export default component$(() => {
  const name = useSignal('Ada');
  const field = useSignal<PmInput>();
  useVisibleTask$(({ cleanup }) => {
    const el = field.value;
    const typed = () => { name.value = el?.value ?? ''; };
    el?.addEventListener('pm-input', typed);
    cleanup(() => el?.removeEventListener('pm-input', typed));
  });
  return <section><pm-input ref={field} label="Name" value={name.value}></pm-input><p>Hello {name.value}</p></section>;
});`} />
<p>Inside Lit components, Prismora elements work in the shadow root as they are; they bring their own styles there and read the theme tokens, which inherit through shadow roots. A class on your own markup (<code>{'<button class="pm-button">'}</code>) needs{' '}<a href="/docs/theming#stylesheets">its sheet</a>{' '}in that root, too.</p>
<p>Without a bundler, use the standalone build, which registers everything:{' '}<code>&lt;script type="module" src="…/prismora.standalone.js"&gt;</code>{' '}with{' '}<code>prismora.css</code>.</p>
<h2 id="form-reset">Form resets</h2>
<p>A reset button and{' '}<code>form.reset()</code>{' '}put every field of a form back. React 19 and SvelteKit also reset a form by themselves when its action has run. With the wrappers, the field, what the form sends and your state agree afterwards:</p>
<table class="pm-table"><thead><tr><th>Framework</th><th>After a reset</th></tr></thead>
<tbody>{each([
      ['React', 'A field with value or checked shows what you give it. Any other field goes back to its default.'],
      ['Vue', 'A field with v-model goes back to its default, and your variable follows it. A field with :value shows what you give it.'],
      ['Svelte', 'A field with bind:value or bind:checked is empty, and so is your variable. A field that is given a value without bind: shows it.'],
      ['Angular', 'Angular resets the controls of the form, and each field shows the value of its control.'],
      ['Solid', 'Solid does nothing on a reset, as with native fields. Cancel the reset and set your signals.'],
    ], ([name, what]) => (<><tr><td>{name}</td><td>{what}</td></tr></>))}</tbody></table>
<p>To show a saved record after an action, give the fields that record. The next save then sends what is on the screen.</p>
<Code code={`// React 19: the form is reset after save, and the fields show the saved user
<form action={save}>
  <Input name="name" label="Name" value={user.name} />
  <Checkbox name="news" checked={user.news}>Newsletter</Checkbox>
  <Button type="submit">Save</Button>
</form>

// SvelteKit: keep what was entered after the action
<form method="POST" use:enhance={() => ({ update }) => update({ reset: false })}>

// Solid: cancel the reset and set the state
<form onReset={(e) => { e.preventDefault(); setName(''); }}>
  <pm-input name="name" label="Name" prop:value={name()} onPm-input={(e) => setName(e.detail.value)} />
  <pm-button type="reset">Start again</pm-button>
</form>`} />
<h2 id="controlled-removal">Removing tags and tabs in a wrapper</h2>
<p>In React, Vue and Svelte, handle <code>pm-remove</code> on the tag or <code>pm-close</code> on the tabs by updating your list. When you supply a listener, the wrapper leaves removal to your renderer. With raw elements, call <code>event.preventDefault()</code> before updating a managed list. A nested field keeps its own model binding.</p>
<Code code={`<Tag removable onPmRemove={() => setTags(tags.filter(t => t.id !== tag.id))}>
  {tag.name}
</Tag>`} />
<h2 id="page-progress">Page progress from your router</h2>
<p><code>.pm-page-progress</code>{' '}is a bar across the top of the window while the next page loads. It reads two custom properties, set on it or on{' '}<code>&lt;html&gt;</code>:{' '}<code>--pm-progress</code>{' '}(0 to 1) and{' '}<code>--pm-progress-visible</code>{' '}(0 or 1). Any router that says when a navigation starts and ends can drive it:</p>
<Code lang="markup" code={`<!-- Once per page. Its style is in components/site.css, which prismora.css and core.css have. -->
<div class="pm-page-progress" aria-hidden="true"></div>`} />
<Code code={`const root = document.documentElement.style;
export const progressStart = () => { root.setProperty('--pm-progress-visible', '1'); root.setProperty('--pm-progress', '0.3'); };
export const progressDone = () => { root.setProperty('--pm-progress', '1'); root.setProperty('--pm-progress-visible', '0'); };`} />
<table class="pm-table"><thead><tr><th>Framework</th><th>Start and end of a navigation</th></tr></thead>
<tbody>{each([
      ['React Router 7 / Remix', 'useNavigation().state is "loading" or "submitting" while one runs: call progressStart and progressDone in an effect on it'],
      ['SvelteKit', 'navigating from $app/state: navigating.to is set while one runs'],
      ['Nuxt', 'useLoadingIndicator() gives progress (0 to 100) and isLoading: set --pm-progress to progress / 100'],
      ['Astro (ClientRouter)', 'the astro:before-preparation and astro:after-swap events on document'],
      ['Fyrqo', 'CSS only: :root { --pm-progress: var(--fyrqo-nav-progress, 0); --pm-progress-visible: 0 } :root[data-nav] { --pm-progress-visible: 1 }'],
    ], ([name, how]) => (<><tr><td>{name}</td><td>{how}</td></tr></>))}</tbody></table>
<h2 id="tailwind-css-v4">Tailwind CSS v4</h2>
<p>Reserve the order in the first stylesheet the page loads. This keeps Preflight below Prismora and lets Tailwind utilities override component styles. In a project with Tailwind, <code>prismora init</code> loads this layer declaration from <code>prismora.layers.css</code>. <code>prismora doctor</code> tells you when the order is missing or comes after a sheet of either.</p>
<Code code={`@layer theme, base, pm, components, utilities;
@import 'tailwindcss';
@import '@prismora/elements/css';
@import './prismora.tailwind.css'; /* exported from the generator */

<div class="bg-accent-soft text-accent-text rounded-lg shadow-2">…</div>`} />
<p>Prismora's elements look the same with Preflight and without. Your own text keeps what Preflight gives it: a link has no underline, and a list no marks. They have both in <code>pm-prose</code>, and a link has its line on a ground with a colour, such as an alert. Elsewhere, add <code>underline</code> to a link that stands in a sentence, so nobody needs the colour to find it.</p>
<p>Write a rule for an element itself, such as <code>pm-divider</code>, in no layer or in one after <code>pm</code>. In <code>base</code> it comes before Prismora's.</p></>
  )
}
