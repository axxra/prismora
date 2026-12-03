import type { Pattern } from './types';

const siteHeader = `<header class="pm-app-bar">
    <a href="/" class="pm-cluster pm-weight-bold" style="color: inherit; text-decoration: none"><pm-icon name="zap" style="color: var(--pm-color-accent-text)"></pm-icon>Lumen</a>
    <span class="pm-spacer"></span>
    <nav aria-label="Main" class="pm-cluster" style="--pm-gap: var(--pm-space-1)">
      <pm-button variant="ghost" tone="neutral" size="sm" href="/pricing">Pricing</pm-button>
      <pm-button variant="ghost" tone="neutral" size="sm" href="/blog">Blog</pm-button>
      <pm-button variant="ghost" tone="neutral" size="sm" href="/sign-in">Sign in</pm-button>
    </nav>
    <pm-button size="sm" href="/sign-up">Start free</pm-button>
  </header>`;

const siteFooter = `<footer class="pm-container pm-cluster" style="padding-block: var(--pm-space-8); border-block-start: 1px solid var(--pm-color-border); justify-content: space-between">
    <span class="pm-text-sm pm-muted">© 2026 Lumen Labs</span>
    <nav aria-label="Footer" class="pm-cluster pm-text-sm">
      <a href="/pricing">Pricing</a><a href="/blog">Blog</a><a href="/privacy">Privacy</a><a href="/terms">Terms</a>
    </nav>
  </footer>`;

export const landing: Pattern = {
  id: 'landing',
  title: 'Landing page',
  category: 'Marketing',
  description: 'Product landing page: header, hero with call to action, logos, feature grid, stats, testimonials, final CTA and footer.',
  html: `<div class="pm-stack" style="--pm-gap: 0">
  ${siteHeader}
  <main class="pm-stack" style="--pm-gap: var(--pm-space-16)">
    <section class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); padding-block: var(--pm-space-16) 0; text-align: center; align-items: center" data-animate="slide-up">
      <pm-tag icon-start="sparkles" tone="accent">New: server-side search</pm-tag>
      <h1 class="pm-display" style="max-inline-size: 18ch">Plan, ship and measure <span class="pm-gradient-text">in one place</span></h1>
      <p class="pm-lead" style="max-inline-size: 40rem">Lumen keeps your roadmap, tasks and metrics together, so the whole team sees the same picture from idea to launch.</p>
      <div class="pm-cluster" style="justify-content: center">
        <pm-button size="lg" href="/sign-up" icon-end="arrow-right">Start free</pm-button>
        <pm-button size="lg" variant="outline" tone="neutral" href="/pricing">See pricing</pm-button>
      </div>
      <p class="pm-text-sm pm-muted">Free for small teams · no card required</p>
    </section>
    <section class="pm-container pm-stack" aria-label="Customers" style="align-items: center; --pm-gap: var(--pm-space-4)">
      <p class="pm-text-sm pm-muted">Trusted by teams at</p>
      <div class="pm-cluster pm-muted pm-weight-semibold" style="justify-content: center; --pm-gap: var(--pm-space-8); font-size: var(--pm-font-size-lg)">
        <span>Northwind</span><span>Globex</span><span>Initech</span><span>Umbrella</span><span>Hooli</span>
      </div>
    </section>
    <section class="pm-container pm-stack" aria-labelledby="features-title" style="--pm-gap: var(--pm-space-8)">
      <div class="pm-stack" style="--pm-gap: var(--pm-space-2); text-align: center">
        <span class="pm-eyebrow">Features</span>
        <h2 id="features-title" class="pm-text-3xl pm-heading">Everything a product team needs</h2>
      </div>
      <div class="pm-grid" style="--pm-grid-min: 16rem" data-stagger>
        <pm-card heading="Roadmaps" description="Plan quarters on a timeline and share them with one link." data-reveal><pm-icon slot="media" name="layout" style="font-size: 2rem; margin: var(--pm-space-4) var(--pm-space-4) 0; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
        <pm-card heading="Boards" description="Drag tasks across columns; on phones, swipe through them." data-reveal><pm-icon slot="media" name="columns" style="font-size: 2rem; margin: var(--pm-space-4) var(--pm-space-4) 0; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
        <pm-card heading="Metrics" description="Connect your data and watch launches land in real time." data-reveal><pm-icon slot="media" name="bar-chart" style="font-size: 2rem; margin: var(--pm-space-4) var(--pm-space-4) 0; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
        <pm-card heading="Automations" description="Move tasks, notify people and close sprints without busywork." data-reveal><pm-icon slot="media" name="zap" style="font-size: 2rem; margin: var(--pm-space-4) var(--pm-space-4) 0; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
        <pm-card heading="Security" description="SSO, roles and an audit log on the Business plan." data-reveal><pm-icon slot="media" name="shield-check" style="font-size: 2rem; margin: var(--pm-space-4) var(--pm-space-4) 0; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
        <pm-card heading="Works everywhere" description="Web, desktop and phones, with offline drafts." data-reveal><pm-icon slot="media" name="monitor" style="font-size: 2rem; margin: var(--pm-space-4) var(--pm-space-4) 0; color: var(--pm-color-accent-text)"></pm-icon></pm-card>
      </div>
    </section>
    <section class="pm-container" aria-label="Results">
      <pm-card surface="gradient">
        <div class="pm-grid" style="--pm-grid-min: 12rem">
          <pm-stat label="Teams" value="12,000+"></pm-stat>
          <pm-stat label="Tasks shipped" value="38M"></pm-stat>
          <pm-stat label="Faster releases" value="2.4×"></pm-stat>
          <pm-stat label="Uptime" value="99.99%"></pm-stat>
        </div>
      </pm-card>
    </section>
    <section class="pm-container pm-stack" aria-labelledby="quotes-title" style="--pm-gap: var(--pm-space-6)">
      <h2 id="quotes-title" class="pm-text-3xl pm-heading" style="text-align: center">Loved by busy teams</h2>
      <pm-carousel label="Testimonials" per-view="2">
        <pm-card><p class="pm-lead">“We replaced three tools and our planning meeting got 30 minutes shorter.”</p><div slot="footer" class="pm-cluster"><pm-avatar name="Grace Hopper" size="sm"></pm-avatar><span class="pm-text-sm">Grace Hopper, Head of Product</span></div></pm-card>
        <pm-card><p class="pm-lead">“The phone app is the first one my team actually opens.”</p><div slot="footer" class="pm-cluster"><pm-avatar name="Alan Turing" size="sm"></pm-avatar><span class="pm-text-sm">Alan Turing, Engineering Lead</span></div></pm-card>
        <pm-card><p class="pm-lead">“Metrics next to the roadmap changed how we decide what to build.”</p><div slot="footer" class="pm-cluster"><pm-avatar name="Katherine Johnson" size="sm"></pm-avatar><span class="pm-text-sm">Katherine Johnson, Founder</span></div></pm-card>
      </pm-carousel>
    </section>
    <section class="pm-container" aria-labelledby="cta-title" style="padding-block-end: var(--pm-space-12)">
      <pm-card elevation="3" style="text-align: center">
        <div class="pm-stack" style="align-items: center; padding-block: var(--pm-space-6)">
          <h2 id="cta-title" class="pm-text-3xl pm-heading">Ready when you are</h2>
          <p class="pm-muted">Set up in two minutes. Bring your team when you like.</p>
          <form class="pm-cluster" method="post" action="/sign-up" style="justify-content: center; inline-size: min(100%, 30rem)">
            <pm-input type="email" name="email" label="Work email" hide-label placeholder="you@company.com" autocomplete="email" required style="flex: 1 1 14rem"></pm-input>
            <pm-button type="submit">Start free</pm-button>
          </form>
        </div>
      </pm-card>
    </section>
  </main>
  ${siteFooter}
</div>`,
};

export const article: Pattern = {
  id: 'article',
  title: 'Blog article',
  category: 'Marketing',
  description: 'Long-form article with author, reading time, readable prose, a callout, code, a table of contents and related posts.',
  html: `<div class="pm-stack" style="--pm-gap: 0">
  ${siteHeader}
  <main class="pm-container" style="padding-block: var(--pm-space-10)">
    <div class="pm-split" data-side="end" style="--pm-side: 15rem; --pm-gap: var(--pm-space-10)">
      <article class="pm-prose" style="margin-inline: auto">
        <pm-breadcrumb label="Breadcrumb">
          <pm-breadcrumb-item href="/blog">Blog</pm-breadcrumb-item>
          <pm-breadcrumb-item current>Engineering</pm-breadcrumb-item>
        </pm-breadcrumb>
        <h1>How we made search feel instant</h1>
        <p class="pm-lead">Debouncing, cancelling stale requests and showing the right state at the right time turned a laggy search box into one people trust.</p>
        <div class="pm-cluster">
          <pm-avatar name="Ada Lovelace" size="sm"></pm-avatar>
          <span class="pm-text-sm">Ada Lovelace · <pm-relative-time datetime="2026-11-28T09:00:00Z" format="datetime" date-style="medium"></pm-relative-time> · 6 min read</span>
        </div>
        <h2 id="debounce">Wait for a pause</h2>
        <p>Every keystroke used to start a request. Waiting 250 ms after the last key cut our search traffic by 70% without anyone noticing a delay.</p>
        <h2 id="cancel">Cancel what is stale</h2>
        <p>A slow answer to an old query must never replace a fast answer to the current one. Each request carries an abort signal, and late responses are ignored.</p>
        <pre><code>const results = await fetch(url, { signal });</code></pre>
        <pm-alert tone="info" heading="Tip">Show “Loading…” while a request is pending, not “No results”. An empty list before the answer arrives looks like a bug.</pm-alert>
        <h2 id="errors">Make failure recoverable</h2>
        <p>When the network fails, say so and offer a Retry button. Keep what the user typed and what they already selected.</p>
        <table>
          <thead><tr><th>Change</th><th>Requests per search</th><th>Perceived speed</th></tr></thead>
          <tbody><tr><td>Before</td><td>9.2</td><td>Laggy</td></tr><tr><td>Debounce</td><td>2.1</td><td>Same</td></tr><tr><td>Debounce + cancel</td><td>1.4</td><td>Instant</td></tr></tbody>
        </table>
        <pm-divider></pm-divider>
        <div class="pm-cluster"><pm-button variant="outline" tone="neutral" size="sm" icon-start="thumbs-up">Helpful</pm-button><pm-copy-button value="https://example.com/blog/instant-search" label="Copy link" show-label size="sm" variant="ghost"></pm-copy-button></div>
      </article>
      <aside class="pm-stack" aria-label="On this page" style="position: sticky; inset-block-start: 5rem; --pm-gap: var(--pm-space-3)">
        <p class="pm-eyebrow">On this page</p>
        <nav aria-label="Table of contents" class="pm-stack pm-text-sm" style="--pm-gap: var(--pm-space-2)">
          <a href="#debounce">Wait for a pause</a>
          <a href="#cancel">Cancel what is stale</a>
          <a href="#errors">Make failure recoverable</a>
        </nav>
        <pm-card size="sm" heading="Subscribe" description="One email a month, no spam.">
          <form class="pm-stack" method="post" action="/subscribe" style="--pm-gap: var(--pm-space-2)">
            <pm-input type="email" name="email" label="Email" hide-label placeholder="you@company.com" size="sm" required></pm-input>
            <pm-button type="submit" size="sm">Subscribe</pm-button>
          </form>
        </pm-card>
      </aside>
    </div>
  </main>
  ${siteFooter}
</div>`,
};

export const notFound: Pattern = {
  id: 'not-found',
  title: 'Error and empty states',
  category: 'Marketing',
  description: 'A friendly 404 page with search and helpful links, plus empty, no-results, offline and permission states to reuse.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-12); padding-block: var(--pm-space-16)">
  <section class="pm-stack" style="align-items: center; text-align: center; --pm-gap: var(--pm-space-4)">
    <p class="pm-display pm-gradient-text" aria-hidden="true">404</p>
    <h1 class="pm-text-3xl pm-heading">We can't find that page</h1>
    <p class="pm-muted" style="max-inline-size: 32rem">It may have moved, or the link has a typo. Try searching, or start from one of these.</p>
    <form class="pm-cluster" role="search" method="get" action="/search" style="justify-content: center; inline-size: min(100%, 28rem)">
      <pm-input type="search" name="q" label="Search the site" hide-label placeholder="Search…" icon-start="search" style="flex: 1"></pm-input>
      <pm-button type="submit">Search</pm-button>
    </form>
    <div class="pm-cluster" style="justify-content: center">
      <pm-button variant="ghost" href="/" icon-start="home">Home</pm-button>
      <pm-button variant="ghost" href="/dashboard" icon-start="layout">Dashboard</pm-button>
      <pm-button variant="ghost" href="/help" icon-start="help-circle">Help centre</pm-button>
    </div>
  </section>
  <section class="pm-stack" aria-labelledby="states-title">
    <h2 id="states-title" class="pm-text-xl pm-heading">Reusable states</h2>
    <div class="pm-grid" style="--pm-grid-min: 17rem">
      <pm-empty-state bordered icon="folder" heading="No projects yet" heading-level="3" description="Create a project to start planning with your team."><pm-button size="sm" icon-start="plus">New project</pm-button></pm-empty-state>
      <pm-empty-state bordered icon="search" heading="No results for “quarterly”" heading-level="3" description="Check the spelling or try fewer words."><pm-button size="sm" variant="outline" tone="neutral">Clear search</pm-button></pm-empty-state>
      <pm-empty-state bordered icon="wifi" heading="You're offline" heading-level="3" description="Changes are saved on this device and sync when you're back."><pm-button size="sm" variant="outline" tone="neutral" icon-start="refresh">Try again</pm-button></pm-empty-state>
      <pm-empty-state bordered icon="lock" heading="You don't have access" heading-level="3" description="Ask an admin of this workspace to invite you."><pm-button size="sm" variant="outline" tone="neutral" icon-start="send">Request access</pm-button></pm-empty-state>
    </div>
  </section>
</main>`,
};
