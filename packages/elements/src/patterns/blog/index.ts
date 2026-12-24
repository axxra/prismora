import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${siteHeader('blog')}
<main class="pm-site-section" data-space="sm">
  <div class="pm-site-intro">
    <span class="pm-eyebrow">Blog</span>
    <h1 class="pm-display">Notes from the team</h1>
    <p class="pm-lead">How we build Lumen: engineering, product and design, written by the people who did the work.</p>
  </div>
  <pm-card surface="gradient">
    <article class="pm-split" style="--pm-side: 22rem; --pm-split-min: 50%">
      <div class="pm-art" data-tone="accent" role="img" aria-label="A chart of the list time falling from 480 to 35 milliseconds"><pm-icon name="trending-down"></pm-icon></div>
      <div class="pm-stack pm-gap-4">
        <div class="pm-cluster pm-gap-2"><pm-badge tone="accent">Featured</pm-badge><pm-badge tone="neutral">{{featured.category}}</pm-badge></div>
        <h2 class="pm-text-3xl pm-heading"><a href="/blog/{{featured.slug}}">{{featured.title}}</a></h2>
        <p class="pm-muted">{{featured.excerpt}}</p>
        <div class="pm-cluster">
          <pm-avatar name="{{featured.author}}" size="sm"></pm-avatar>
          <span class="pm-stack pm-gap-0 pm-grow"><strong class="pm-text-sm">{{featured.author}}</strong><span class="pm-text-xs pm-muted">{{featured.date}} · {{featured.minutes}}</span></span>
          <pm-button variant="outline" tone="neutral" size="sm" icon-end="arrow-right" href="/blog/{{featured.slug}}">Read the post</pm-button>
        </div>
      </div>
    </article>
  </pm-card>
  <section class="pm-stack" aria-labelledby="posts-title" data-state="ready" data-ref="region">
    <div class="pm-section-header">
      <h2 id="posts-title" class="pm-section-title" data-ref="posts-title">All posts</h2>
      <span class="pm-text-sm pm-muted" role="status" data-show="ready empty" data-ref="summary">{{summary}}</span>
    </div>
    <pm-filter-bar label="Search posts" placeholder="Search posts" data-ref="search">
      <pm-segmented label="Category" value="all" data-ref="category">
        <template each="categories" as="c">
          <pm-segment value="{{c.value}}">{{c.label}} <span class="pm-text-xs pm-muted pm-tabular" data-show="ready empty">{{c.count}}</span></pm-segment>
        </template>
      </pm-segmented>
    </pm-filter-bar>
    <div class="pm-stack">
      <div class="pm-grid" data-min="lg" data-show="ready" data-ref="posts">
        <template each="posts" as="post">
          <pm-card size="sm" data-slug="{{post.slug}}" hidden="{{post.later}}">
            <div class="pm-stack pm-gap-3">
              <div class="pm-art" data-tone="{{post.tone}}" aria-hidden="true"><pm-icon name="{{post.icon}}"></pm-icon></div>
              <div class="pm-cluster pm-gap-2"><pm-badge tone="neutral">{{post.category}}</pm-badge><span class="pm-text-xs pm-muted">{{post.minutes}}</span></div>
              <h3 class="pm-text-lg pm-heading"><a href="/blog/{{post.slug}}">{{post.title}}</a></h3>
              <p class="pm-text-sm pm-muted">{{post.excerpt}}</p>
              <div class="pm-cluster pm-gap-2">
                <pm-avatar name="{{post.author}}" size="xs"></pm-avatar>
                <span class="pm-text-xs pm-muted">{{post.author}} · {{post.date}}</span>
              </div>
            </div>
          </pm-card>
        </template>
      </div>
      <pm-pagination label="Pages of posts" pages="{{pages}}" page="1" data-show="ready" data-ref="pages"></pm-pagination>
      <div class="pm-grid" data-min="lg" data-show="loading" role="status" aria-label="Loading posts">
        <pm-skeleton height="18rem"></pm-skeleton>
        <pm-skeleton height="18rem"></pm-skeleton>
        <pm-skeleton height="18rem"></pm-skeleton>
      </div>
      <pm-empty-state data-show="empty" bordered icon="search" heading="No post matches" heading-level="3" description="Try another category or fewer words.">
        <pm-button variant="outline" tone="neutral" data-action="clear">Clear filters</pm-button>
      </pm-empty-state>
      <pm-alert live data-show="error" tone="danger" heading="Posts could not be loaded">
        The blog did not answer. Your filters are kept.
        <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
      </pm-alert>
    </div>
  </section>
  <div class="pm-cta">
    <h2>A post a week, in your inbox</h2>
    <p class="pm-lead">Engineering and product notes. No marketing, unsubscribe in one click.</p>
    <form class="pm-cluster pm-justify-center pm-items-start" method="post" novalidate data-ref="form">
      <pm-input type="email" name="email" label="Email" hide-label placeholder="you@company.com" autocomplete="email" icon-start="mail" required data-ref="email"></pm-input>
      <pm-button type="submit" data-ref="submit">Subscribe</pm-button>
    </form>
    <pm-alert live tone="danger" heading="You are not subscribed yet" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
    <pm-result status="success" heading="You are subscribed" heading-level="3" data-ref="done" hidden>
      <pm-button variant="link" data-action="again">Use another address</pm-button>
    </pm-result>
  </div>
</main>
${siteFooter}
</div>`;

export const blog = definePattern({
  id: 'blog',
  title: 'Blog index',
  category: 'Marketing',
  tags: ['blog', 'posts', 'filters', 'search', 'pagination', 'subscribe', 'states'],
  description: 'A blog index: a featured post, posts to filter by category and search, pages, an empty state, a checked subscribe form, and loading and error states.',
  states: ['loading', 'empty', 'error'],
  source: page,
  data,
  behavior: setup,
});
