import './RootPage.css'
import { each, lens, state } from '#lib/reactive.ts'
import { LiveTemplate } from '#lib/components/LiveTemplate.tsx'
import { Code } from '#lib/components/Code.tsx'
import { HeroScene } from '#lib/hero/HeroScene.tsx'
import { PrismField } from '#lib/hero/PrismField.tsx'
import { InstallTabs } from '#lib/components/InstallTabs.tsx'
import { Segmented } from '#lib/components/Segmented.tsx'
import { SURFACES } from '@prismora/theme'

import { CATALOG, FRAMEWORKS, snippet, type Framework } from '@prismora/elements/catalog';
import { PATTERNS } from '@prismora/elements/patterns';
import { icon } from '@prismora/icons';
import { ICON_NAMES, iconByName } from '@prismora/icons/all';
import { CATEGORIES } from '#lib/api.ts';
// One example, shown in each framework exactly as the converter writes it.
const SAMPLE = `<pm-card heading="Invite a teammate">
  <pm-input label="Email" type="email" name="email" required></pm-input>
  <pm-select label="Role" name="role" value="editor">
    <option value="viewer">Viewer</option>
    <option value="editor">Editor</option>
  </pm-select>
  <pm-button slot="footer" icon-start="mail">Send invite</pm-button>
</pm-card>`;
const FEATURED = ['dashboard', 'orders', 'analytics', 'inbox', 'board', 'chat', 'checkout', 'landing'];
const SHOWCASE_ICONS = ['home', 'search', 'bell', 'user', 'settings', 'calendar', 'mail', 'message-circle', 'heart', 'star', 'bookmark', 'share',
  'upload', 'download', 'file-text', 'folder', 'image', 'camera', 'credit-card', 'shopping-cart', 'bar-chart', 'trending-up', 'zap', 'code',
  'terminal', 'database', 'cloud', 'lock', 'shield-check', 'globe', 'map-pin', 'sparkles'];

const top = CATALOG.filter((e) => !e.childOf);

export const loader = () => ({
  frameworks: [...FRAMEWORKS],
  /** The example as each framework writes it (`html`: as it is, which is also what the page shows live). */
  code: Object.fromEntries(FRAMEWORKS.map((fw) => [fw, fw === 'html' ? SAMPLE : snippet(SAMPLE, fw, 'Invite')])) as Record<Framework, string>,
  templates: PATTERNS.length,
  featured: FEATURED.map((id) => PATTERNS.find((p) => p.id === id)).filter((p) => !!p).map((p) => ({ id: p.id, title: p.title })),
  components: top.length,
  byCategory: CATEGORIES.map((c) => ({ c: c as string, items: top.filter((e) => e.category === c).map((e) => e.tag) })),
  icons: ICON_NAMES.length,
  showcase: SHOWCASE_ICONS.map((name) => ({ name, svg: icon(iconByName(name), { label: name, size: 22 }) })),
});

type PageData = ReturnType<typeof loader>

const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };

export default function RootPage(props: { data: PageData }) {
  'use island';
  // What the page shows of the catalogue, the templates, the icons and the code converter comes from the server
    // load (+page.server.ts): a few names, 32 icons and one example, not the four of them.
    

    
    const fw = state<Framework>('react');
    const FAQ = [
      { q: 'Do I need a framework?', a: 'No. The CSS works on plain HTML with classes, and the components are standard custom elements. Wrappers for React, Vue, Svelte, Solid and Angular add typed props and events.' },
      { q: 'Can I use only a few components?', a: 'Yes. Each element is its own module with its own CSS. Import a button and you ship a button; real Vite builds in the test suite check the sizes.' },
      { q: 'How do themes stay accessible?', a: 'Every text and background pair is generated to meet WCAG AA contrast, in light and dark, for any seed colour. The generator shows each ratio and the CLI checks your theme with `prismora doctor`.' },
      { q: 'Does it work with Tailwind CSS?', a: 'Yes. Prismora styles live in cascade layers, so utilities win without !important, and the generator exports a Tailwind preset that maps your theme to utility classes.' },
      { q: 'Is it good on phones?', a: 'Components adapt on small screens. Add the `mobile` attribute and the app shell becomes a native layout: a tab bar and large titles on phones, a rail and side-by-side panes on tablets, bottom sheets and swipe actions. Remove it for plain responsive web.' },
      { q: 'What does it cost?', a: 'Nothing. Prismora is open source under the MIT licence, with open-licence fonts and icons included.' },
    ];
    const surfaces = SURFACES;
    // What `prismora init` sets up (KINDS in the CLI, which a page cannot import: packages/mcp/test/drift.test.ts compares the two).
    const frameworks = ['Fyrqo', 'HTML', 'React', 'Next.js', 'React Router', 'TanStack Start', 'Preact', 'Vue', 'Nuxt', 'Svelte', 'SvelteKit', 'Solid', 'SolidStart', 'Angular', 'Astro', 'Qwik', 'Lit'];
    const features = [
      { t: 'One seed → every theme', d: 'An OKLCH engine generates 12-step scales for accent, secondary, neutral and status roles — light, dark and any named theme — with contrast guaranteed by tests.' },
      { t: 'Five surface styles', d: 'Flat, outline, gradient, glass and neumorphic are token sets. Every component supports every surface, globally or per component.' },
      { t: 'Motion that respects people', d: 'Spring easings as CSS linear(), entry/exit with @starting-style, scroll-driven reveals and view transitions — all reduced-motion aware.' },
      { t: 'Works in every framework', d: 'Layered CSS + standard web components, with generated typed wrappers for React, Vue, Svelte, Solid and Angular.' },
      { t: 'Accessible by default', d: 'Native dialog, popover, details and form controls; WCAG 2.2 contrast checks; forced-colors support; visible focus everywhere.' },
      { t: 'Built for AI agents', d: 'A machine-readable components.json, llms.txt, an MCP server and a CLI, so coding agents use the system correctly.' },
    ];
  return (
    <><section class="hero s-root-page"><PrismField />
<div class="pm-container hero-grid"><div class="pm-stack home-section-body"><span class="pm-eyebrow" data-animate="slide-up">Design system · 2026</span>
<h1 class="pm-display headline" data-animate="slide-up">One seed.<br /><span class="pm-gradient-text">Every theme.</span></h1>
<p class="pm-lead" data-animate="slide-up">
Prismora turns a single brand colour into accessible light, dark and custom themes, five surface styles and a
        motion system — then ships it as plain CSS and web components that work in any framework.
</p>
<div class="pm-cluster" data-animate="slide-up"><a class="pm-button" data-size="lg" href="/generator">Open the theme generator</a>{' '}
<a class="pm-button" data-size="lg" data-variant="soft" data-tone="neutral" href="/docs">Read the docs</a></div>
<div data-animate="slide-up"><InstallTabs /></div></div>
<div class="prism-stage"><HeroScene /></div></div></section>
<section class="pm-container pm-stack home-section s-root-page" data-first><div class="pm-stack section-head"><span class="pm-eyebrow">Surfaces</span>
<h2>Same component, five materials</h2>
<p class="pm-muted">Every card below is the same markup with a different{' '}<code>data-surface</code>.</p></div>
<div class="site-demo-box surfaces">{each(surfaces, (s) => (<><div class="pm-card" data-surface={s} data-reveal><span class="pm-eyebrow">{s}</span>
<div class="pm-card-title">Monthly revenue</div>
<div class="metric">$48.2k{' '}<span class="pm-badge" data-tone="success">+12%</span></div>
<progress class="pm-progress" value="72" max="100" aria-label="Goal progress"></progress>
<div class="pm-cluster"><button class="pm-button" data-size="sm">Details</button>{' '}
<button class="pm-button" data-size="sm" data-variant="soft">Share</button></div></div></>))}</div></section>
<section class="pm-container pm-stack home-section s-root-page"><div class="pm-cluster pm-justify-between pm-items-end"><div class="pm-stack section-head"><span class="pm-eyebrow">Templates</span>
<h2>Start from a real screen</h2>
<p class="pm-muted pm-measure">{props.data.templates}{' '}page templates in which every control works: tables that search, sort and page, forms that check what you type, wizards, chat, checkout. Each comes with typed sample data and one behaviour file that runs in every framework.</p></div>
<a class="pm-button" data-variant="soft" data-tone="neutral" href="/examples">All templates</a></div>
<ul class="pm-grid tpl-facts pm-text-sm" data-fit role="list"><li><strong>Your data in one file.</strong>{' '}Replace{' '}<code>data.ts</code>{' '}with rows from your API; the page reads nothing else.</li>
<li><strong>Every state.</strong>{' '}Loading, empty and error are designed, and you can preview each.</li>
<li><strong>Phone and tablet.</strong>{' '}A tab bar, sheets and large titles as a native app, or responsive web.</li>
<li><strong>One command.</strong>{' '}<code>npx @prismora/cli add orders --write</code></li></ul>
<ul class="tpl-strip" role="list">{each(props.data.featured, (p) => (<>{/* The template drawn live (LiveTemplate) in Prismora's card; its link (pm-card-link) opens the whole card. */}
<li class="pm-card" data-interactive data-size="sm"><div class="pm-card-media"><LiveTemplate id={p.id} title={p.title} /></div>
<a class="pm-card-link strip-title" href={`/examples/${p.id}`}>{p.title}</a></li></>))}</ul></section>
<section class="pm-container pm-stack home-section s-root-page"><div class="pm-stack section-head"><span class="pm-eyebrow">Why Prismora</span>
<h2>Modern platform features, not workarounds</h2></div>
<div class="pm-grid features" data-stagger>{each(features, (f) => (<><div class="pm-card" data-size="sm" data-reveal><div class="pm-card-title">{f.t}</div>
<p class="pm-muted pm-text-sm">{f.d}</p></div></>))}</div></section>
<section class="pm-container pm-stack home-section s-root-page"><div class="pm-stack section-head"><span class="pm-eyebrow">{props.data.components}{' '}components</span>
<h2>Everything a real app needs</h2>
<p class="pm-muted pm-measure">Forms, data, navigation and overlays — combobox, date picker, data table, command palette, tree, file upload and more. Each one is keyboard-complete, form-associated where it makes sense, and themeable.</p></div>
<div class="cats">{each(props.data.byCategory, ({ c, items }) => (<><div class="pm-card" data-size="sm"><div class="pm-card-title">{c}{' '}<span class="pm-muted pm-text-sm">{items.length}</span></div>
<ul class="pm-cluster chips" role="list">{each(items, (tag) => (<><li><a class="pm-tag chip" data-size="sm" href={`/components/${tag.replace(/^pm-/, '')}`}>{tag.replace(/^pm-/, '').replace(/-/g, ' ')}</a></li></>))}</ul></div></>))}</div></section>
<section class="pm-container pm-stack home-section s-root-page"><div class="pm-stack section-head"><span class="pm-eyebrow">Ship only what you use</span>
<h2>Import one component, bundle one component</h2>
<p class="pm-muted pm-measure">Every element, stylesheet and icon is its own module. Bundlers drop everything you don't import — verified by real Vite builds in the test suite.</p></div>
<div class="pm-grid size-cards"><Code label="Tree-shaking example" code={`// tokens, theme and base styles
import '@prismora/css/foundation.css';
// just <pm-button> and its CSS
import '@prismora/elements/button';
import { toast } from '@prismora/elements/toast';
// one icon
import { check } from '@prismora/icons';`} />
<table class="pm-table sizes"><caption class="pm-visually-hidden">Bundle size per import (gzip)</caption>
<thead><tr><th scope="col">You import</th><th class="pm-text-end" scope="col">Shipped (gzip)</th></tr></thead>
<tbody><tr><td><code>@prismora/elements/button</code></td><td>≈ 11 KB</td></tr>
<tr><td><code>Button</code>{' '}from{' '}<code>@prismora/react</code></td><td>≈ 12 KB</td></tr>
<tr><td><code>toast</code></td><td>≈ 4 KB</td></tr>
<tr><td>one icon</td><td>&lt; 1 KB</td></tr>
<tr><td><code>foundation.css</code></td><td>≈ 12 KB</td></tr></tbody></table></div></section>
<section class="pm-container pm-stack home-section s-root-page"><div class="pm-cluster pm-justify-between pm-items-end"><div class="pm-stack section-head"><span class="pm-eyebrow">{props.data.icons}{' '}icons</span>
<h2>Icons that match the system</h2>
<p class="pm-muted pm-measure">One stroke style on a 24px grid. They inherit colour and size from text, and each is a separate export.</p></div>
<a class="pm-button" data-variant="soft" href="/docs/icons">Browse all icons</a></div>
<ul class="pm-grid icon-wall" role="list" aria-label="Icon samples">{each(props.data.showcase, (i) => (<><li title={i.name} innerHTML={i.svg} /></>))}</ul></section>
<section class="pm-container pm-stack home-section s-root-page"><div class="pm-stack section-head"><span class="pm-eyebrow">Any stack</span>
<h2>Install once, use everywhere</h2></div>
<div class="pm-cluster">{each(frameworks, (f) => (<><span class="pm-badge" data-size="lg" data-tone="neutral">{f}</span></>))}</div>
<p class="pm-muted pm-measure"><code>prismora init</code>{' '}sets up each of them, and each is tested with a fresh app before a release (<a href="/docs/frameworks">framework guide</a>). The same markup in each framework:</p>
<div class="fw-demo"><div class="pm-stack fw-copy"><Segmented value={lens(() => fw.value, (v) => (fw.value = v as never))} options={props.data.frameworks.map((f) => ({ value: f, label: FW_LABEL[f] }))} name="home-fw" label="Framework" />
<Code code={props.data.code[fw.value]} label={`${FW_LABEL[fw.value]} example`} /></div>
<div class="site-demo-box fw-live" innerHTML={props.data.code.html} /></div></section>
<section class="pm-container pm-stack home-section s-root-page"><div class="pm-stack section-head"><span class="pm-eyebrow">Questions</span>
<h2>Good to know</h2></div>
<div class="pm-grid faq" data-fit>{each(FAQ, (f) => (<><details class="pm-details"><summary>{f.q}</summary><p class="pm-muted" innerHTML={f.a.replace(/`([^`]+)`/g, '<code>$1</code>')} /></details></>))}</div></section>
<section class="pm-container home-section s-root-page"><div class="pm-card cta" data-surface="gradient"><PrismField origin="center" intensity={0.7} />
<h2>Pick a colour. Ship a product.</h2>
<p class="pm-muted">Generate your theme in the browser, or set up a project in one command.</p>
<div class="pm-cluster pm-justify-center"><a class="pm-button" data-size="lg" href="/generator">Open the theme generator</a>{' '}
<a class="pm-button" data-size="lg" data-variant="outline" data-tone="neutral" href="/docs">Get started</a></div></div></section></>
  )
}
