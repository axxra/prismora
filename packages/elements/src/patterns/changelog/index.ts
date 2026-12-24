import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${siteHeader()}
<main class="pm-site-section" data-space="sm">
  <div class="pm-site-intro">
    <span class="pm-eyebrow">Changelog</span>
    <h1>What is new in Lumen</h1>
    <p class="pm-lead">A release every two weeks. The latest is {{latest}}.</p>
  </div>
  <div class="pm-split" data-side="end" style="--pm-side: 20rem; --pm-gap: var(--pm-space-8)">
    <div class="pm-stack">
      <div class="pm-filter-bar">
        <pm-segmented label="Show changes" value="all" size="sm" data-ref="kind">
          <pm-segment value="all">All</pm-segment>
          <pm-segment value="new">New</pm-segment>
          <pm-segment value="improved">Improved</pm-segment>
          <pm-segment value="fixed">Fixed</pm-segment>
        </pm-segmented>
        <span class="pm-spacer"></span>
        <pm-input type="search" label="Search the changelog" hide-label placeholder="Search changes" icon-start="search" size="sm" clearable data-ref="search"></pm-input>
      </div>
      <div class="pm-stack pm-gap-6" data-ref="releases">
        <template each="releases" as="release">
          <article class="pm-stack pm-gap-3" data-version="{{release.version}}" hidden="{{release.older}}">
            <header class="pm-cluster">
              <pm-badge tone="neutral" size="lg">{{release.version}}</pm-badge>
              <h2 class="pm-section-title" id="v{{release.version}}">{{release.title}}</h2>
              <span class="pm-spacer"></span>
              <span class="pm-text-sm pm-muted">{{release.date}}</span>
            </header>
            <pm-list bordered divided label="Changes in {{release.version}}">
              <template each="release.changes" as="change">
                <pm-list-item heading="{{change.text}}" data-kind="{{change.kind}}"><pm-badge slot="start" tone="{{change.tone}}">{{change.label}}</pm-badge></pm-list-item>
              </template>
            </pm-list>
          </article>
        </template>
      </div>
      <pm-empty-state icon="search" heading="No change matches" description="Try another word, or show every kind of change." bordered data-ref="none" hidden>
        <pm-button variant="outline" tone="neutral" data-action="clear">Show everything</pm-button>
      </pm-empty-state>
      <div data-ref="older-row"><pm-button variant="outline" tone="neutral" data-action="older">Show older releases</pm-button></div>
    </div>
    <aside class="pm-stack pm-sticky-side" aria-label="Follow the changelog" style="--pm-sticky-top: 5rem">
      <pm-card heading="Get the changes by email">
        <form class="pm-stack" method="post" novalidate data-ref="form">
          <pm-input label="Email" type="email" name="email" autocomplete="email" icon-start="mail" required hint="One email per release. Stop any time." data-ref="email"></pm-input>
          <pm-alert live tone="danger" heading="You are not subscribed yet" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
          <pm-button type="submit" data-ref="submit">Subscribe</pm-button>
        </form>
        <pm-alert live tone="success" heading="You are subscribed" data-ref="subscribed" hidden>
          <span data-ref="subscribed-text"></span>
          <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="unsubscribe">Undo</pm-button>
        </pm-alert>
      </pm-card>
      <pm-card heading="Jump to a release" size="sm">
        <nav class="pm-stack pm-gap-1" aria-label="Releases" data-ref="jump">
          <template each="releases" as="release">
            <a class="pm-text-sm" href="#v{{release.version}}" data-jump="{{release.version}}">{{release.version}} · {{release.title}}</a>
          </template>
        </nav>
      </pm-card>
      <a class="pm-cluster pm-gap-1 pm-text-sm" href="/changelog.xml"><pm-icon name="rss"></pm-icon>RSS feed</a>
    </aside>
  </div>
</main>
${siteFooter}
</div>`;

export const changelog = definePattern({
  id: 'changelog',
  title: 'Changelog',
  category: 'Marketing',
  tags: ['changelog', 'releases', 'filters', 'search', 'subscribe'],
  description: 'Release notes to filter by kind and search, older releases on request, links that jump to a release, and a checked subscribe form.',
  source: page,
  data,
  behavior: setup,
});
