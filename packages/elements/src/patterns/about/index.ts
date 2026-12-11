import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-0">
${siteHeader()}
<main>
  <section class="pm-hero">
    <span class="pm-eyebrow">About Lumen</span>
    <h1 class="pm-display">We build the place where product teams agree</h1>
    <p class="pm-lead">Plans go stale when they live apart from the work. We started Lumen so that the plan, the work and the numbers are one thing that the whole team can trust.</p>
    <div class="pm-cluster pm-justify-center">
      <pm-button size="lg" href="/careers" icon-end="arrow-right">Join the team</pm-button>
      <pm-button size="lg" variant="outline" tone="neutral" href="/contact">Talk to us</pm-button>
    </div>
  </section>
  <section class="pm-site-section" data-space="sm" aria-label="Lumen in numbers">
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
  <section class="pm-site-section" aria-labelledby="story-title">
    <div class="pm-split" style="--pm-side: 22rem; --pm-gap: var(--pm-space-10)">
      <div class="pm-stack pm-gap-4">
        <span class="pm-eyebrow">Our story</span>
        <h2 id="story-title" class="pm-text-3xl pm-heading">From one long meeting to twelve thousand teams</h2>
        <p class="pm-muted">We are a small company on purpose: 64 people who would rather ship something useful every week than something big once a year.</p>
      </div>
      <pm-timeline label="Our history">
        <template each="history" as="step">
          <pm-timeline-item heading="{{step.title}}" time="{{step.year}}" icon="{{step.icon}}" tone="{{step.tone}}">{{step.text}}</pm-timeline-item>
        </template>
      </pm-timeline>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="values-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">What we value</span>
      <h2 id="values-title">How we work</h2>
    </div>
    <div class="pm-grid" data-fit>
      <template each="values" as="value">
        <pm-card>
          <div class="pm-feature">
            <span class="pm-feature-icon" data-tone="{{value.tone}}"><pm-icon name="{{value.icon}}"></pm-icon></span>
            <h3>{{value.title}}</h3>
            <p>{{value.text}}</p>
          </div>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="team-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">The team</span>
      <h2 id="team-title">The people behind Lumen</h2>
      <p class="pm-muted" role="status" data-ref="team-count">{{teamCount}}</p>
      <pm-segmented label="Department" value="all" data-ref="department">
        <template each="departments" as="d">
          <pm-segment value="{{d.value}}">{{d.label}}</pm-segment>
        </template>
      </pm-segmented>
    </div>
    <ul class="pm-grid" role="list" style="--pm-grid-min: min(13rem, 40%)" data-ref="team">
      <template each="team" as="person">
        <li data-department="{{person.department}}">
          <pm-card size="sm">
            <div class="pm-stack pm-gap-2 pm-items-center pm-text-center">
              <pm-avatar name="{{person.name}}" size="lg"></pm-avatar>
              <strong>{{person.name}}</strong>
              <span class="pm-text-sm pm-muted">{{person.role}}</span>
              <span class="pm-text-xs pm-muted">{{person.place}}</span>
            </div>
          </pm-card>
        </li>
      </template>
    </ul>
    <pm-empty-state icon="users" heading="Nobody here yet" description="This team is being formed now. The first person could be you." bordered data-ref="no-team" hidden>
      <pm-button href="/careers">See open roles</pm-button>
      <pm-button variant="outline" tone="neutral" data-action="everyone">Show everyone</pm-button>
    </pm-empty-state>
  </section>
  <section class="pm-site-section" aria-labelledby="backers-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">Backed by</span>
      <h2 id="backers-title">Investors who think in decades</h2>
    </div>
    <ul class="pm-cluster pm-justify-center" role="list" aria-label="Investors">
      <template each="backers" as="backer">
        <li class="pm-logo"><pm-icon name="{{backer.icon}}"></pm-icon>{{backer.name}}</li>
      </template>
    </ul>
    <div class="pm-grid" data-min="lg" data-fit>
      <template each="press" as="quote">
        <pm-card>
          <figure class="pm-quote">
            <blockquote>“{{quote.text}}”</blockquote>
            <figcaption><pm-icon name="newspaper"></pm-icon><strong>{{quote.source}}</strong></figcaption>
          </figure>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="cta-title">
    <div class="pm-cta">
      <h2 id="cta-title">Help us build it</h2>
      <p class="pm-lead">We hire in Europe and the Americas, in an office or from home.</p>
      <div class="pm-cluster pm-justify-center">
        <pm-button size="lg" href="/careers" icon-end="arrow-right">See open roles</pm-button>
      </div>
    </div>
  </section>
</main>
${siteFooter}
</div>`;

export const about = definePattern({
  id: 'about',
  title: 'About page',
  category: 'Marketing',
  tags: ['marketing', 'company', 'team', 'timeline', 'values'],
  description: 'Company page: mission, figures that count up, history as a timeline, values, the team with a department filter, investors and press, and a way to the jobs.',
  source: page,
  data,
  behavior: setup,
});
