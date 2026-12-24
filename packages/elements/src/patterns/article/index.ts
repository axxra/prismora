import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${siteHeader('blog')}
<main class="pm-site-section" data-space="sm">
  <div class="pm-split" data-side="end" style="--pm-side: 17rem; --pm-gap: var(--pm-space-10)">
    <article class="pm-stack pm-gap-6" data-ref="article">
      <header class="pm-stack pm-gap-4">
        <pm-breadcrumb label="Breadcrumb">
          <pm-breadcrumb-item href="/blog">Blog</pm-breadcrumb-item>
          <pm-breadcrumb-item href="/blog/engineering">{{post.category}}</pm-breadcrumb-item>
          <pm-breadcrumb-item current>{{post.title}}</pm-breadcrumb-item>
        </pm-breadcrumb>
        <h1 class="pm-text-4xl pm-heading">{{post.title}}</h1>
        <p class="pm-lead">{{post.lead}}</p>
        <div class="pm-cluster">
          <pm-avatar name="{{post.author}}" size="md"></pm-avatar>
          <div class="pm-stack pm-gap-0 pm-grow"><strong>{{post.author}}</strong><span class="pm-text-sm pm-muted">{{post.role}} · {{post.date}} · {{post.minutes}}</span></div>
          <pm-toggle size="sm" data-ref="like"><pm-icon name="heart"></pm-icon><span class="pm-visually-hidden">Like this post:</span><span data-ref="likes">{{likesText}}</span><span class="pm-visually-hidden">likes</span></pm-toggle>
          <pm-copy-button size="sm" variant="outline" label="Copy the link to this post" show-label data-ref="share"></pm-copy-button>
        </div>
      </header>
      <div class="pm-art" data-size="cover" data-tone="accent" role="img" aria-label="A chart of the list time falling from 480 to 35 milliseconds"><pm-icon name="trending-down"></pm-icon></div>
      <div class="pm-prose" data-ref="body">
        <template each="sections" as="section">
          <section aria-labelledby="{{section.id}}">
            <h2 id="{{section.id}}">{{section.title}}</h2>
            <template each="section.paragraphs" as="paragraph">
              <p>{{paragraph.text}}</p>
            </template>
          </section>
        </template>
      </div>
      <pm-card surface="gradient">
        <form class="pm-stack" method="post" novalidate data-ref="form">
          <div class="pm-stack pm-gap-1">
            <h2 class="pm-section-title">More like this, every week</h2>
            <p class="pm-muted">Engineering notes from the team. No marketing.</p>
          </div>
          <div class="pm-cluster pm-items-start">
            <pm-input class="pm-grow" label="Email" hide-label type="email" name="email" autocomplete="email" placeholder="you@company.com" icon-start="mail" required data-ref="email"></pm-input>
            <pm-button type="submit" data-ref="submit">Subscribe</pm-button>
          </div>
          <pm-alert live tone="danger" heading="You are not subscribed yet" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
        </form>
        <pm-result status="success" heading="You are subscribed" heading-level="2" data-ref="done" hidden></pm-result>
      </pm-card>
    </article>
    <aside class="pm-stack pm-sticky-side" aria-label="About this post" style="--pm-sticky-top: 5rem">
      <pm-progress label="Read so far" value="0" max="100" size="sm" show-value data-ref="progress"></pm-progress>
      <span class="pm-eyebrow">On this page</span>
      <nav class="pm-toc" aria-label="On this page" data-ref="toc">
        <template each="sections" as="section">
          <a href="#{{section.id}}">{{section.title}}</a>
        </template>
      </nav>
    </aside>
  </div>
  <section class="pm-stack" aria-labelledby="related-title">
    <h2 id="related-title" class="pm-section-title">Keep reading</h2>
    <div class="pm-grid" data-min="lg">
      <template each="related" as="item">
        <pm-card size="sm">
          <div class="pm-feature">
            <span class="pm-feature-icon" data-tone="{{item.tone}}"><pm-icon name="{{item.icon}}"></pm-icon></span>
            <h3><a href="/blog">{{item.title}}</a></h3>
            <p>{{item.text}}</p>
            <span class="pm-text-xs pm-muted">{{item.category}} · {{item.minutes}}</span>
          </div>
        </pm-card>
      </template>
    </div>
  </section>
</main>
${siteFooter}
</div>`;

export const article = definePattern({
  id: 'article',
  title: 'Article',
  category: 'Marketing',
  tags: ['blog', 'article', 'prose', 'table of contents'],
  description: 'A blog post: a table of contents that follows the reader, reading progress, like, copy link, a checked subscribe form and related posts.',
  source: page,
  data,
  behavior: setup,
});
