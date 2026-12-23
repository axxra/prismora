import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

/** The product inside the hero's window: real components, so it follows the theme, the mode and the surface. */
const product = `<div class="pm-hero-media" aria-label="Lumen, the product" role="img">
      <div class="pm-window-bar">lumen.example / overview</div>
      <div class="pm-window-body pm-bento pm-gap-3" inert>
        <pm-card size="sm" data-span="4"><pm-stat label="Shipped this sprint" value="34 tasks" delta="+12%" trend="up" icon="check-circle"></pm-stat></pm-card>
        <pm-card size="sm" data-span="4"><pm-stat label="Cycle time" value="2.1 days" delta="−0.6 d" trend="down" inverse icon="clock"></pm-stat></pm-card>
        <pm-card size="sm" data-span="4"><pm-stat label="Goal: activation" value="41.8%" delta="+3.2 pt" trend="up" icon="target"></pm-stat></pm-card>
        <pm-card size="sm" data-span="8" heading="Activation after the new onboarding">
          <pm-chart type="area" label="Activation rate per week" height="200" hide-legend value-suffix="%" labels="W40,W41,W42,W43,W44,W45,W46,W47,W48,W49" values="33,34,33.5,35,36.2,37,38.4,39.1,40.6,41.8"></pm-chart>
        </pm-card>
        <pm-card size="sm" data-span="4" heading="This week">
          <div class="pm-stack pm-gap-3">
            <pm-progress label="Navigation and tab bar" value="75" size="sm" show-value></pm-progress>
            <pm-progress label="Sign-up flow" value="50" size="sm" tone="secondary" show-value></pm-progress>
            <pm-progress label="Accessibility audit" value="100" size="sm" tone="success" show-value></pm-progress>
            <pm-avatar-group label="Team" max="4" size="sm">
              <pm-avatar name="Ada Lovelace"></pm-avatar>
              <pm-avatar name="Grace Hopper"></pm-avatar>
              <pm-avatar name="Alan Turing"></pm-avatar>
              <pm-avatar name="Katherine Johnson"></pm-avatar>
              <pm-avatar name="Linus Torvalds"></pm-avatar>
            </pm-avatar-group>
          </div>
        </pm-card>
      </div>
    </div>`;

const page = `<div class="pm-shell">
${siteHeader('product')}
<main>
  <section class="pm-hero">
    <pm-tag icon-start="sparkles" tone="accent">New: metrics beside your roadmap</pm-tag>
    <h1 class="pm-display">One place for your<br><pm-typewriter class="pm-text-accent" words="{{words}}" label="roadmaps, sprints, launches and metrics"></pm-typewriter></h1>
    <p class="pm-lead">Lumen keeps the plan, the work and the numbers together, so the whole team sees the same picture from the first idea to the launch.</p>
    <div class="pm-cluster pm-justify-center">
      <pm-button size="lg" href="/sign-up" icon-end="arrow-right">Start free</pm-button>
      <pm-button size="lg" variant="outline" tone="neutral" href="/pricing">See pricing</pm-button>
    </div>
    <p class="pm-text-sm pm-muted">Free for teams of up to five · no card needed</p>
    ${product}
  </section>
  <section class="pm-site-section" data-space="sm" aria-label="Customers">
    <p class="pm-text-sm pm-muted pm-text-center">Trusted by product teams at</p>
    <pm-marquee label="Customers" fade speed="30">
      <template each="logos" as="logo">
        <span class="pm-logo"><pm-icon name="{{logo.icon}}"></pm-icon>{{logo.name}}</span>
      </template>
    </pm-marquee>
  </section>
  <section class="pm-site-section" aria-labelledby="features-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">Features</span>
      <h2 id="features-title">Everything a product team needs, nothing it has to maintain</h2>
      <p class="pm-lead">Six tools most teams stitch together, built as one.</p>
    </div>
    <div class="pm-grid" data-min="lg" data-stagger>
      <template each="features" as="feature">
        <pm-card data-reveal>
          <div class="pm-feature">
            <span class="pm-feature-icon" data-tone="{{feature.tone}}"><pm-icon name="{{feature.icon}}"></pm-icon></span>
            <h3>{{feature.title}}</h3>
            <p>{{feature.text}}</p>
          </div>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="steps-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">How it works</span>
      <h2 id="steps-title">From a spreadsheet to a shipped quarter</h2>
    </div>
    <ol class="pm-grid" data-min="lg" data-fit role="list">
      <template each="steps" as="step">
        <li class="pm-feature">
          <span class="pm-feature-icon pm-tabular" aria-hidden="true">{{step.number}}</span>
          <h3>{{step.title}}</h3>
          <p>{{step.text}}</p>
        </li>
      </template>
    </ol>
    <pm-card surface="gradient">
      <ul class="pm-grid pm-text-center" data-min="sm" data-fit role="list">
        <template each="figures" as="figure">
          <li class="pm-stack pm-gap-1">
            <strong class="pm-cluster pm-gap-0 pm-justify-center pm-items-baseline pm-text-4xl pm-tabular"><pm-format-number value="{{figure.value}}" count-up></pm-format-number>{{figure.suffix}}</strong>
            <span class="pm-text-sm pm-muted">{{figure.label}}</span>
          </li>
        </template>
      </ul>
    </pm-card>
  </section>
  <section class="pm-site-section" aria-labelledby="quotes-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">Customers</span>
      <h2 id="quotes-title">Teams ship more when they see the same picture</h2>
    </div>
    <div class="pm-grid" data-min="lg" data-fit>
      <template each="quotes" as="quote">
        <pm-card>
          <figure class="pm-quote">
            <pm-rating label="5 of 5 stars" value="5" readonly size="sm"></pm-rating>
            <blockquote>“{{quote.text}}”</blockquote>
            <figcaption>
              <pm-avatar name="{{quote.name}}" size="sm"></pm-avatar>
              <span class="pm-stack pm-gap-0"><strong>{{quote.name}}</strong><span class="pm-muted">{{quote.role}}</span></span>
            </figcaption>
          </figure>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="faq-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">Questions</span>
      <h2 id="faq-title">Good to know before you start</h2>
    </div>
    <pm-accordion single class="pm-measure">
      <template each="faqs" as="faq">
        <pm-accordion-item heading="{{faq.question}}">{{faq.answer}}</pm-accordion-item>
      </template>
    </pm-accordion>
  </section>
  <section class="pm-site-section" aria-labelledby="cta-title">
    <div class="pm-cta">
      <h2 id="cta-title">Ready when you are</h2>
      <p class="pm-lead">Set up in two minutes. Bring your team when you like.</p>
      <form class="pm-cluster pm-justify-center pm-items-start" method="post" data-ref="signup" novalidate>
        <pm-input type="email" name="email" label="Work email" hide-label placeholder="you@company.com" autocomplete="email" required data-ref="email"></pm-input>
        <pm-button type="submit" icon-end="arrow-right" data-ref="submit">Start free</pm-button>
      </form>
      <pm-alert live tone="danger" heading="We could not sign you up" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
      <pm-result status="success" heading="Check your inbox" heading-level="3" data-ref="done" hidden>
        <pm-button variant="link" data-action="again">Use another address</pm-button>
      </pm-result>
      <p class="pm-text-sm pm-muted">No card needed. Cancel whenever you like.</p>
    </div>
  </section>
</main>
${siteFooter}
</div>`;

export const landing = definePattern({
  id: 'landing',
  title: 'Landing page',
  category: 'Marketing',
  tags: ['marketing', 'hero', 'features', 'testimonials', 'faq', 'form'],
  description: 'Product landing page: sticky header, hero with a live product window, customer logos, features, steps, figures, quotes, questions and a sign-up form.',
  source: page,
  data,
  behavior: setup,
});
