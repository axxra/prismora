import { siteFooter, siteHeader } from './site';
import type { Pattern } from './types';

export const article: Pattern = {
  id: 'article',
  title: 'Blog article',
  category: 'Marketing',
  description: 'Long-form article with author, reading time, readable prose, a callout, code, a table of contents and related posts.',
  html: `<div class="pm-stack" style="--pm-gap: 0">
  ${siteHeader('blog')}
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
