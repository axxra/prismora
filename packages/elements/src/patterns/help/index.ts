import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${siteHeader('help')}
<main>
  <section class="pm-hero" data-space="sm" aria-labelledby="help-title">
    <span class="pm-eyebrow">Help centre</span>
    <h1 id="help-title">How can we help?</h1>
    <form class="pm-measure" role="search" novalidate data-ref="search-form">
      <pm-input type="search" name="q" label="Search the help centre" hide-label placeholder="Search {{total}}" icon-start="search" size="lg" clearable data-ref="search"></pm-input>
    </form>
  </section>
  <section class="pm-site-section" data-space="sm" aria-label="Help articles">
    <h2 class="pm-visually-hidden">Topics</h2>
    <div class="pm-grid" data-min="lg" data-ref="categories">
      <template each="categories" as="c">
        <pm-card size="sm">
          <div class="pm-feature">
            <span class="pm-feature-icon" data-tone="{{c.tone}}"><pm-icon name="{{c.icon}}"></pm-icon></span>
            <h3>{{c.title}}</h3>
            <p>{{c.text}}</p>
          </div>
          <pm-button slot="footer" variant="link" icon-end="arrow-right" data-action="category" data-category="{{c.id}}">{{c.count}}</pm-button>
        </pm-card>
      </template>
    </div>
    <div class="pm-stack" data-ref="results" hidden>
      <div class="pm-cluster">
        <h2 class="pm-section-title" data-ref="results-title">Articles</h2>
        <span class="pm-spacer"></span>
        <pm-button variant="ghost" tone="neutral" size="sm" icon-start="arrow-left" data-action="all">All topics</pm-button>
      </div>
      <pm-list bordered divided label="Articles" data-ref="articles">
        <template each="articles" as="a">
          <pm-list-item icon-start="file-text" icon-end="chevron-right" heading="{{a.title}}" description="{{a.text}}" href="/help/{{a.id}}" data-category="{{a.category}}"></pm-list-item>
        </template>
      </pm-list>
      <pm-empty-state icon="search" heading="No article matches" description="Try other words, or write to us and a person answers." bordered data-ref="none" hidden>
        <pm-button href="/contact">Contact support</pm-button>
      </pm-empty-state>
    </div>
  </section>
  <section class="pm-site-section" data-space="sm" aria-labelledby="faq-title">
    <div class="pm-site-intro">
      <h2 id="faq-title">Questions people ask most</h2>
    </div>
    <div class="pm-measure" data-ref="faq">
      <pm-accordion single>
        <template each="questions" as="q">
          <pm-accordion-item heading="{{q.title}}" data-id="{{q.id}}">
            <div class="pm-stack pm-gap-3">
              <p>{{q.text}}</p>
              <div class="pm-cluster pm-gap-2 pm-text-sm">
                <span class="pm-muted" data-thanks>Did this answer your question?</span>
                <pm-button size="xs" variant="outline" tone="neutral" icon-start="thumbs-up" data-action="helpful" data-answer="yes">Yes</pm-button>
                <pm-button size="xs" variant="outline" tone="neutral" icon-start="thumbs-down" data-action="helpful" data-answer="no">No</pm-button>
              </div>
            </div>
          </pm-accordion-item>
        </template>
      </pm-accordion>
    </div>
  </section>
  <section class="pm-site-section" data-space="sm" aria-labelledby="contact-title">
    <div class="pm-cta">
      <h2 id="contact-title">Still stuck?</h2>
      <p>A person answers within one working day, on the Business plan within four hours.</p>
      <div class="pm-cluster pm-justify-center">
        <pm-button size="lg" href="/contact" icon-start="mail">Contact support</pm-button>
        <pm-button size="lg" variant="outline" tone="neutral" href="/status" icon-start="activity">System status</pm-button>
      </div>
    </div>
  </section>
</main>
${siteFooter}
</div>`;

export const help = definePattern({
  id: 'help',
  title: 'Help centre',
  category: 'Marketing',
  tags: ['help', 'search', 'faq', 'support'],
  description: 'A help centre: search across every article as you type, topics that open their articles, questions with "did this help?", and a way to a person.',
  source: page,
  data,
  behavior: setup,
});
