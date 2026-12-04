<script lang="ts">
  import Code from '$lib/components/Code.svelte';
  import HeroScene from '$lib/hero/HeroScene.svelte';
  import { CATALOG } from '@prismora/elements/catalog';
  import { icon } from '@prismora/icons';
  import { ICON_NAMES, iconByName } from '@prismora/icons/all';
  import { CATEGORIES } from '$lib/api';
  import InstallTabs from '$lib/components/InstallTabs.svelte';
  import Segmented from '$lib/components/Segmented.svelte';
  import { FRAMEWORKS, snippet, type Framework } from '@prismora/elements/catalog';
  import { PATTERNS } from '@prismora/elements/patterns';

  // One example, shown in each framework exactly as the converter writes it.
  const SAMPLE = `<pm-card heading="Invite a teammate">
  <pm-input label="Email" type="email" name="email" required></pm-input>
  <pm-select label="Role" name="role" value="editor">
    <option value="viewer">Viewer</option>
    <option value="editor">Editor</option>
  </pm-select>
  <pm-button slot="footer" icon-start="mail">Send invite</pm-button>
</pm-card>`;
  const FW_LABEL: Record<Framework, string> = { html: 'HTML', react: 'React', vue: 'Vue', svelte: 'Svelte', solid: 'Solid', angular: 'Angular' };
  let fw = $state<Framework>('react');
  const featured = ['dashboard', 'orders', 'analytics', 'inbox', 'board', 'chat', 'checkout', 'landing'].map((id) => PATTERNS.find((p) => p.id === id)).filter((p) => !!p);
  const FAQ = [
    { q: 'Do I need a framework?', a: 'No. The CSS works on plain HTML with classes, and the components are standard custom elements. Wrappers for React, Vue, Svelte, Solid and Angular add typed props and events.' },
    { q: 'Can I use only a few components?', a: 'Yes. Each element is its own module with its own CSS. Import a button and you ship a button; real Vite builds in the test suite check the sizes.' },
    { q: 'How do themes stay accessible?', a: 'Every text and background pair is generated to meet WCAG AA contrast, in light and dark, for any seed colour. The generator shows each ratio and the CLI checks your theme with `prismora doctor`.' },
    { q: 'Does it work with Tailwind CSS?', a: 'Yes. Prismora styles live in cascade layers, so utilities win without !important, and the generator exports a Tailwind preset that maps your theme to utility classes.' },
    { q: 'Is it good on phones?', a: 'Components adapt on small screens. Add the `mobile` attribute and the app shell becomes a native layout: a tab bar and large titles on phones, a rail and side-by-side panes on tablets, bottom sheets and swipe actions. Remove it for plain responsive web.' },
    { q: 'What does it cost?', a: 'Nothing. Prismora is open source under the MIT licence, with open-licence fonts and icons included.' },
  ];
  const top = CATALOG.filter((e) => !e.childOf);
  const byCategory = CATEGORIES.map((c) => ({ c, items: top.filter((e) => e.category === c) }));
  const showcaseIcons = ['home', 'search', 'bell', 'user', 'settings', 'calendar', 'mail', 'message-circle', 'heart', 'star', 'bookmark', 'share',
    'upload', 'download', 'file-text', 'folder', 'image', 'camera', 'credit-card', 'shopping-cart', 'bar-chart', 'trending-up', 'zap', 'code',
    'terminal', 'database', 'cloud', 'lock', 'shield-check', 'globe', 'map-pin', 'sparkles'];
  const surfaces = ['flat', 'outline', 'gradient', 'glass', 'neumorphic'] as const;
  const frameworks = ['HTML', 'React', 'Next.js', 'React Router', 'TanStack Start', 'Preact', 'Vue', 'Nuxt', 'Svelte', 'SvelteKit', 'Solid', 'SolidStart', 'Angular', 'Astro', 'Qwik', 'Lit'];
  const features = [
    { t: 'One seed → every theme', d: 'An OKLCH engine generates 12-step scales for accent, secondary, neutral and status roles — light, dark and any named theme — with contrast guaranteed by tests.' },
    { t: 'Five surface styles', d: 'Flat, outline, gradient, glass and neumorphic are token sets. Every component supports every surface, globally or per component.' },
    { t: 'Motion that respects people', d: 'Spring easings as CSS linear(), entry/exit with @starting-style, scroll-driven reveals and view transitions — all reduced-motion aware.' },
    { t: 'Works in every framework', d: 'Layered CSS + standard web components, with generated typed wrappers for React, Vue, Svelte, Solid and Angular.' },
    { t: 'Accessible by default', d: 'Native dialog, popover, details and form controls; WCAG 2.2 contrast checks; forced-colors support; visible focus everywhere.' },
    { t: 'Built for AI agents', d: 'A machine-readable components.json, llms.txt, an MCP server and a CLI, so coding agents use the system correctly.' },
  ];
</script>


<section class="hero">
  <div class="pm-container hero-grid">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-6)">
      <span class="eyebrow" data-animate="slide-up">Design system · 2026</span>
      <h1 class="headline" data-animate="slide-up">One seed.<br /><span class="pm-gradient-text">Every theme.</span></h1>
      <p class="lead" data-animate="slide-up">
        Prismora turns a single brand colour into accessible light, dark and custom themes, five surface styles and a
        motion system — then ships it as plain CSS and web components that work in any framework.
      </p>
      <div class="pm-cluster" data-animate="slide-up">
        <a class="pm-button" data-size="lg" href="/generator">Open the theme generator</a>
        <a class="pm-button" data-size="lg" data-variant="outline" data-tone="neutral" href="/docs">Read the docs</a>
      </div>
      <div data-animate="slide-up"><InstallTabs /></div>
    </div>
    <div class="prism-stage"><HeroScene /></div>
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Surfaces</span>
    <h2>Same component, five materials</h2>
    <p class="pm-muted">Every card below is the same markup with a different <code>data-surface</code>.</p>
  </div>
  <div class="demo-box surfaces">
    {#each surfaces as s}
      <div class="pm-card" data-surface={s} data-reveal>
        <span class="eyebrow">{s}</span>
        <div class="pm-card-title">Monthly revenue</div>
        <div class="metric">$48.2k <span class="pm-badge" data-tone="success">+12%</span></div>
        <progress class="pm-progress" value="72" max="100" aria-label="Goal progress"></progress>
        <div class="pm-cluster">
          <button class="pm-button" data-size="sm">Details</button>
          <button class="pm-button" data-size="sm" data-variant="soft">Share</button>
        </div>
      </div>
    {/each}
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-cluster" style="justify-content: space-between; align-items: end">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
      <span class="eyebrow">Templates</span>
      <h2>Start from a real screen</h2>
      <p class="pm-muted" style="max-inline-size: 44rem">{PATTERNS.length} page templates in which every control works: tables that search, sort and page, forms that check what you type, wizards, chat, checkout. Each comes with typed sample data and one behaviour file that runs in every framework.</p>
    </div>
    <a class="pm-button" data-variant="outline" data-tone="neutral" href="/examples">All templates</a>
  </div>
  <ul class="tpl-facts pm-text-sm" role="list">
    <li><strong>Your data in one file.</strong> Replace <code>data.ts</code> with rows from your API; the page reads nothing else.</li>
    <li><strong>Every state.</strong> Loading, empty and error are designed, and you can preview each.</li>
    <li><strong>Phone and tablet.</strong> A tab bar, sheets and large titles as a native app, or responsive web.</li>
    <li><strong>One command.</strong> <code>npx @prismora/cli add orders --write</code></li>
  </ul>
  <ul class="tpl-strip" role="list">
    {#each featured as p}
      <li><a href="/examples/{p.id}">
        <img class="shot-light" src="/thumbs/{p.id}-light.webp" alt="" width="640" height="400" loading="lazy" decoding="async" />
        <img class="shot-dark" src="/thumbs/{p.id}-dark.webp" alt="" width="640" height="400" loading="lazy" decoding="async" />
        <span>{p.title}</span>
      </a></li>
    {/each}
  </ul>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Why Prismora</span>
    <h2>Modern platform features, not workarounds</h2>
  </div>
  <div class="pm-grid" style="--pm-grid-min: 18rem" data-stagger>
    {#each features as f}
      <div class="pm-card" data-size="sm" data-reveal>
        <div class="pm-card-title">{f.t}</div>
        <p class="pm-muted pm-text-sm">{f.d}</p>
      </div>
    {/each}
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">{top.length} components</span>
    <h2>Everything a real app needs</h2>
    <p class="pm-muted" style="max-inline-size: 44rem">Forms, data, navigation and overlays — combobox, date picker, data table, command palette, tree, file upload and more. Each one is keyboard-complete, form-associated where it makes sense, and themeable.</p>
  </div>
  <div class="cats">
    {#each byCategory as { c, items }}
      <div class="pm-card" data-size="sm">
        <div class="pm-card-title">{c} <span class="pm-muted pm-text-sm">{items.length}</span></div>
        <ul class="chips">
          {#each items as e}<li><a href="/components/{e.tag.replace(/^pm-/, '')}">{e.tag.replace(/^pm-/, '').replace(/-/g, ' ')}</a></li>{/each}
        </ul>
      </div>
    {/each}
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Ship only what you use</span>
    <h2>Import one component, bundle one component</h2>
    <p class="pm-muted" style="max-inline-size: 44rem">Every element, stylesheet and icon is its own module. Bundlers drop everything you don't import — verified by real Vite builds in the test suite.</p>
  </div>
  <div class="pm-grid" style="--pm-grid-min: 20rem">
    <Code label="Tree-shaking example" code={`// tokens, theme and base styles
import '@prismora/css/foundation.css';
// just <pm-button> and its CSS
import '@prismora/elements/button';
import { toast } from '@prismora/elements/toast';
// one icon
import { check } from '@prismora/icons';`} />
    <table class="pm-table sizes">
      <caption class="pm-visually-hidden">Bundle size per import (gzip)</caption>
      <thead><tr><th scope="col">You import</th><th scope="col" style="text-align: end">Shipped (gzip)</th></tr></thead>
      <tbody>
        <tr><td><code>@prismora/elements/button</code></td><td>≈ 11 KB</td></tr>
        <tr><td><code>Button</code> from <code>@prismora/react</code></td><td>≈ 12 KB</td></tr>
        <tr><td><code>toast</code></td><td>≈ 4 KB</td></tr>
        <tr><td>one icon</td><td>&lt; 1 KB</td></tr>
        <tr><td><code>foundation.css</code></td><td>≈ 10 KB</td></tr>
      </tbody>
    </table>
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-cluster" style="justify-content: space-between; align-items: end">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
      <span class="eyebrow">{ICON_NAMES.length} icons</span>
      <h2>Icons that match the system</h2>
      <p class="pm-muted" style="max-inline-size: 40rem">One stroke style on a 24px grid. They inherit colour and size from text, and each is a separate export.</p>
    </div>
    <a class="pm-button" data-variant="soft" href="/docs/icons">Browse all icons</a>
  </div>
  <ul class="icon-wall" aria-label="Icon samples">
    {#each showcaseIcons as n}<li title={n}>{@html icon(iconByName(n), { label: n, size: 22 })}</li>{/each}
  </ul>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Any stack</span>
    <h2>Install once, use everywhere</h2>
  </div>
  <div class="pm-cluster">
    {#each frameworks as f}<span class="pm-badge" data-size="lg" data-tone="neutral">{f}</span>{/each}
  </div>
  <p class="pm-muted" style="max-inline-size: 44rem"><code>prismora init</code> sets up each of them, and each is tested with a fresh app before a release (<a href="/docs/frameworks">framework guide</a>). The same markup in each framework:</p>
  <div class="fw-demo">
    <div class="pm-stack" style="--pm-gap: var(--pm-space-3); min-inline-size: 0">
      <Segmented bind:value={fw} options={FRAMEWORKS.map((f) => ({ value: f, label: FW_LABEL[f] }))} name="home-fw" label="Framework" />
      <Code code={fw === 'html' ? SAMPLE : snippet(SAMPLE, fw, 'Invite')} label="{FW_LABEL[fw]} example" />
    </div>
    <div class="demo-box fw-live">{@html SAMPLE}</div>
  </div>
</section>

<section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); margin-block-start: var(--pm-space-16)">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="eyebrow">Questions</span>
    <h2>Good to know</h2>
  </div>
  <div class="faq">
    {#each FAQ as f}
      <details class="pm-card" data-size="sm"><summary>{f.q}</summary><p class="pm-muted">{@html f.a.replace(/`([^`]+)`/g, '<code>$1</code>')}</p></details>
    {/each}
  </div>
</section>

<section class="pm-container" style="margin-block-start: var(--pm-space-16)">
  <div class="pm-card cta" data-surface="gradient">
    <h2>Pick a colour. Ship a product.</h2>
    <p class="pm-muted">Generate your theme in the browser, or set up a project in one command.</p>
    <div class="pm-cluster" style="justify-content: center">
      <a class="pm-button" data-size="lg" href="/generator">Open the theme generator</a>
      <a class="pm-button" data-size="lg" data-variant="outline" data-tone="neutral" href="/docs">Get started</a>
    </div>
  </div>
</section>

<style>
  .cats { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: var(--pm-space-4); }
  .chips { display: flex; flex-wrap: wrap; gap: var(--pm-space-1-5, 0.375rem); margin: var(--pm-space-2) 0 0; padding: 0; list-style: none; }
  .chips a { display: inline-block; padding: 2px var(--pm-space-2); border-radius: 999px; background: var(--pm-color-bg-muted); color: var(--pm-color-fg); font-size: var(--pm-font-size-xs); text-decoration: none; text-transform: capitalize; }
  .chips a:hover { background: var(--pm-color-accent-soft); color: var(--pm-color-accent-text); }
  .sizes td:last-child { text-align: end; font-variant-numeric: tabular-nums; }
  .icon-wall { display: grid; grid-template-columns: repeat(auto-fill, minmax(3.25rem, 1fr)); gap: var(--pm-space-2); margin: 0; padding: 0; list-style: none; }
  .icon-wall li { display: grid; place-items: center; aspect-ratio: 1; border: 1px solid var(--pm-color-border); border-radius: var(--pm-radius-md); color: var(--pm-color-fg); background: var(--pm-color-bg-surface); }
  .icon-wall li:hover { color: var(--pm-color-accent-text); border-color: var(--pm-color-accent-border); }
  .hero { padding-block: var(--pm-space-20) var(--pm-space-16); overflow: clip; }
  .hero-grid { display: grid; grid-template-columns: 1.15fr 0.85fr; gap: var(--pm-space-10); align-items: center; }
  @media (width < 56rem) { .hero-grid { grid-template-columns: 1fr; } .prism-stage { display: none; } }
  .headline { font-size: clamp(2.6rem, 1.4rem + 5vw, 5rem); line-height: 1.02; letter-spacing: -0.035em; }
  .lead { font-size: var(--pm-font-size-lg); color: var(--pm-color-fg-muted); max-inline-size: 38rem; }
  .fw-demo { display: grid; grid-template-columns: minmax(0, 1.2fr) minmax(0, .8fr); gap: var(--pm-space-4); align-items: start; }
  .fw-live { display: grid; place-items: center; align-self: stretch; }
  .fw-live :global(pm-card) { inline-size: min(100%, 22rem); }
  @media (width < 56rem) { .fw-demo { grid-template-columns: minmax(0, 1fr); } }
  .tpl-strip { display: grid; grid-auto-flow: column; grid-auto-columns: minmax(15rem, 1fr); gap: var(--pm-space-4); margin: 0; padding: 0 0 var(--pm-space-2); list-style: none; overflow-x: auto; scroll-snap-type: x proximity; scrollbar-width: thin; }
  .tpl-strip li { scroll-snap-align: start; }
  .tpl-strip a { display: grid; gap: var(--pm-space-2); color: inherit; text-decoration: none; font-weight: var(--pm-font-weight-semibold); font-size: var(--pm-font-size-sm); }
  .tpl-strip img { inline-size: 100%; block-size: auto; aspect-ratio: 16 / 10; border: 1px solid var(--pm-color-border); border-radius: var(--pm-radius-lg); background: var(--pm-color-bg-muted); transition: translate var(--pm-duration-fast), border-color var(--pm-duration-fast); }
  .tpl-strip a:hover img { translate: 0 -2px; border-color: var(--pm-color-accent-border); }
  .shot-dark { display: none !important; }
  :global(:root[data-mode='dark']) .shot-dark { display: block !important; }
  :global(:root[data-mode='dark']) .shot-light { display: none; }
  @media (prefers-color-scheme: dark) {
    :global(:root:not([data-mode])) .shot-dark { display: block !important; }
    :global(:root:not([data-mode])) .shot-light { display: none; }
  }
  .faq { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 24rem), 1fr)); gap: var(--pm-space-3); align-items: start; }
  .faq summary { cursor: pointer; font-weight: var(--pm-font-weight-semibold); }
  .faq p { margin: var(--pm-space-2) 0 0; }
  .cta { display: grid; gap: var(--pm-space-4); justify-items: center; text-align: center; padding: var(--pm-space-12) var(--pm-space-6); }
  .cta h2, .cta p { margin: 0; }
  .prism-stage { position: relative; display: grid; place-items: center; }
  .surfaces { display: grid; grid-template-columns: repeat(auto-fit, minmax(13rem, 1fr)); gap: var(--pm-space-4); }
  .metric { font-size: var(--pm-font-size-2xl); font-weight: 700; display: flex; align-items: center; gap: .5rem; }
  .tpl-facts { display: grid; grid-template-columns: repeat(auto-fit, minmax(min(100%, 15rem), 1fr)); gap: var(--pm-space-3) var(--pm-space-6); padding: 0; margin: 0; list-style: none; color: var(--pm-color-fg-muted); }
  .tpl-facts strong { display: block; color: var(--pm-color-fg); }
</style>
