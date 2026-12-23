import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

/** The product, in three views: real components, so it follows the theme, the mode and the surface. */
const window = `<div class="pm-hero-media">
      <div class="pm-window-bar">lumen.example / launch plan</div>
      <div class="pm-window-body">
        <pm-tabs label="Views of the launch plan" variant="pills">
          <pm-tab>Roadmap</pm-tab>
          <pm-tab>Board</pm-tab>
          <pm-tab>Metrics</pm-tab>
          <pm-tab-panel>
            <pm-timeline label="Launch roadmap">
              <pm-timeline-item heading="Private beta" time="October" tone="success" icon="check">Forty teams, weekly calls.</pm-timeline-item>
              <pm-timeline-item heading="Phone app" time="November" tone="info" icon="smartphone">Tab bar, sheets and offline drafts.</pm-timeline-item>
              <pm-timeline-item heading="Public launch" time="January" icon="rocket">Pricing page and press.</pm-timeline-item>
            </pm-timeline>
          </pm-tab-panel>
          <pm-tab-panel>
            <div class="pm-stack pm-gap-3">
              <pm-progress label="Onboarding emails" value="80" size="sm" show-value></pm-progress>
              <pm-progress label="Store listing" value="45" size="sm" tone="secondary" show-value></pm-progress>
              <pm-progress label="Accessibility audit" value="100" size="sm" tone="success" show-value></pm-progress>
              <pm-avatar-group label="Team" max="4" size="sm">
                <pm-avatar name="Ada Lovelace"></pm-avatar>
                <pm-avatar name="Grace Hopper"></pm-avatar>
                <pm-avatar name="Alan Turing"></pm-avatar>
                <pm-avatar name="Katherine Johnson"></pm-avatar>
                <pm-avatar name="Linus Torvalds"></pm-avatar>
              </pm-avatar-group>
            </div>
          </pm-tab-panel>
          <pm-tab-panel>
            <pm-chart type="area" label="Weekly active teams" height="180" hide-legend labels="W1,W2,W3,W4,W5,W6,W7,W8" values="120,180,240,310,360,450,520,610"></pm-chart>
          </pm-tab-panel>
        </pm-tabs>
      </div>
    </div>`;

const page = `<div class="pm-shell">
${siteHeader()}
<main>
  <section class="pm-hero">
    <span class="pm-eyebrow">Features</span>
    <h1 class="pm-display">Plan it, build it, see it work</h1>
    <p class="pm-lead">Everything a product team needs from the first idea to the number it moved, in one place that stays out of the way.</p>
    <div class="pm-cluster pm-justify-center">
      <pm-button size="lg" href="/sign-up" icon-end="arrow-right">Start free</pm-button>
      <pm-button size="lg" variant="outline" tone="neutral" href="/pricing">See pricing</pm-button>
    </div>
  </section>
  <section class="pm-site-section" data-space="sm" aria-labelledby="jobs-title">
    <div class="pm-site-intro">
      <h2 id="jobs-title">Built around the work you do</h2>
      <p class="pm-lead" role="status" data-ref="feature-count">{{featureCount}}</p>
      <pm-segmented label="Show features for" value="all" data-ref="job">
        <template each="jobs" as="job">
          <pm-segment value="{{job.value}}">{{job.label}}</pm-segment>
        </template>
      </pm-segmented>
    </div>
    <div class="pm-grid" data-min="lg" data-ref="features">
      <template each="features" as="feature">
        <pm-card data-job="{{feature.job}}">
          <div class="pm-feature">
            <span class="pm-feature-icon" data-tone="{{feature.tone}}"><pm-icon name="{{feature.icon}}"></pm-icon></span>
            <h3>{{feature.title}}</h3>
            <p>{{feature.text}}</p>
          </div>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="spotlight-title">
    <div class="pm-split" style="--pm-side: 24rem; --pm-split-min: 50%; --pm-gap: var(--pm-space-10)">
      <div class="pm-stack pm-gap-5">
        <span class="pm-eyebrow">Spotlight</span>
        <h2 id="spotlight-title" class="pm-text-3xl pm-heading">One plan, seen the way each person needs it</h2>
        <p class="pm-muted">Product managers read the roadmap, engineers move cards, and leads watch the number. It is the same plan underneath, so nobody copies anything over.</p>
        <ul class="pm-stack pm-gap-4" role="list" aria-label="Why teams switch">
          <template each="spotlight" as="point">
            <li class="pm-feature">
              <span class="pm-feature-icon" data-tone="success"><pm-icon name="{{point.icon}}"></pm-icon></span>
              <h3>{{point.title}}</h3>
              <p>{{point.text}}</p>
            </li>
          </template>
        </ul>
      </div>
      ${window}
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="integrations-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">Integrations</span>
      <h2 id="integrations-title">Works with the tools you have</h2>
      <pm-input class="pm-full" type="search" label="Search integrations" hide-label placeholder="Search integrations" icon-start="search" clearable data-ref="integration-search"></pm-input>
    </div>
    <div class="pm-grid" data-min="lg" data-ref="integrations">
      <template each="integrations" as="item">
        <pm-card size="sm" data-integration="{{item.name}} {{item.text}} {{item.kind}}">
          <div class="pm-feature">
            <span class="pm-feature-icon" data-tone="accent"><pm-icon name="{{item.icon}}"></pm-icon></span>
            <h3>{{item.name}}</h3>
            <p>{{item.text}}</p>
            <span class="pm-text-xs pm-muted">{{item.kind}}</span>
          </div>
        </pm-card>
      </template>
    </div>
    <pm-empty-state icon="search" heading="No integration matches" description="Anything with an API connects through webhooks." bordered data-ref="no-integrations" hidden>
      <pm-button variant="outline" tone="neutral" data-action="clear-search">Show all integrations</pm-button>
    </pm-empty-state>
  </section>
  <section class="pm-site-section" aria-labelledby="compare-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">Compared</span>
      <h2 id="compare-title">Lumen, spreadsheets or a stack of tools</h2>
    </div>
    <pm-table label="Lumen compared with spreadsheets and separate tools" stack="auto" striped columns="{{compareColumns}}" rows="{{compare}}"></pm-table>
  </section>
  <section class="pm-site-section" aria-labelledby="faq-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">Questions</span>
      <h2 id="faq-title">Before you switch</h2>
    </div>
    <pm-accordion single class="pm-measure">
      <template each="faqs" as="faq">
        <pm-accordion-item heading="{{faq.question}}">{{faq.answer}}</pm-accordion-item>
      </template>
    </pm-accordion>
  </section>
  <section class="pm-site-section" aria-labelledby="cta-title">
    <div class="pm-cta">
      <h2 id="cta-title">See it with your own plan</h2>
      <p class="pm-lead">Import a spreadsheet and have a roadmap in two minutes.</p>
      <form class="pm-cluster pm-justify-center pm-items-start" method="post" data-ref="signup" novalidate>
        <pm-input type="email" name="email" label="Work email" hide-label placeholder="you@company.com" autocomplete="email" required data-ref="email"></pm-input>
        <pm-button type="submit" icon-end="arrow-right" data-ref="submit">Start free</pm-button>
      </form>
      <pm-alert live tone="danger" heading="We could not sign you up" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
      <pm-result status="success" heading="Check your inbox" heading-level="3" data-ref="done" hidden>
        <pm-button variant="link" data-action="again">Use another address</pm-button>
      </pm-result>
    </div>
  </section>
</main>
${siteFooter}
</div>`;

export const features = definePattern({
  id: 'features',
  title: 'Features page',
  category: 'Marketing',
  tags: ['marketing', 'features', 'integrations', 'comparison', 'faq', 'form'],
  description: 'Product features by job with a switch, a spotlight with a live product window, searchable integrations, a comparison table, questions and a sign-up form.',
  source: page,
  data,
  behavior: setup,
});
