import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-0">
${siteHeader('pricing')}
<main>
  <section class="pm-hero">
    <span class="pm-eyebrow">Pricing</span>
    <h1 class="pm-display">A plan for every team size</h1>
    <p class="pm-lead">Start free. Pay per person when your team grows. Cancel whenever you like.</p>
    <div class="pm-cluster pm-justify-center pm-gap-4">
      <pm-segmented label="Billing period" value="{{period}}" data-ref="period">
        <pm-segment value="monthly">Monthly</pm-segment>
        <pm-segment value="yearly">Yearly <pm-badge tone="success">Save 20%</pm-badge></pm-segment>
      </pm-segmented>
    </div>
    <pm-slider class="pm-measure" label="People on your team" min="1" max="100" value="{{seats}}" show-value data-ref="seats"></pm-slider>
  </section>
  <section class="pm-site-section" data-space="sm" aria-label="Plans">
    <div class="pm-grid pm-items-stretch" data-min="lg" data-fit data-lane data-ref="plans">
      <template each="plans" as="plan">
        <pm-card elevation="{{plan.elevation}}" data-plan="{{plan.id}}">
          <div class="pm-stack pm-gap-5">
            <div class="pm-stack pm-gap-1">
              <div class="pm-cluster">
                <h2 class="pm-section-title pm-grow">{{plan.name}}</h2>
                <template if="plan.popular">
                  <pm-badge tone="accent" variant="solid">Most popular</pm-badge>
                </template>
              </div>
              <p class="pm-text-sm pm-muted">{{plan.tagline}}</p>
            </div>
            <div class="pm-stack pm-gap-1">
              <p class="pm-cluster pm-items-baseline"><strong class="pm-text-4xl pm-tabular" data-price>{{plan.price}}</strong><span class="pm-text-sm pm-muted" data-unit>{{plan.unit}}</span></p>
              <p class="pm-text-sm pm-muted pm-tabular" data-total>{{plan.total}}</p>
            </div>
            <pm-button class="pm-full" variant="{{plan.variant}}" tone="{{plan.tone}}" href="{{plan.href}}">{{plan.cta}}</pm-button>
            <ul class="pm-stack pm-gap-2" role="list" aria-label="{{plan.name}} includes">
              <template each="plan.features" as="feature">
                <li class="pm-cluster pm-items-start pm-text-sm"><pm-icon name="check" class="pm-text-success"></pm-icon><span class="pm-grow">{{feature}}</span></li>
              </template>
            </ul>
          </div>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="compare-title">
    <div class="pm-site-intro">
      <h2 id="compare-title">Compare the plans</h2>
    </div>
    <pm-table label="Plan comparison" stack="auto" striped columns="{{compareColumns}}" rows="{{compare}}"></pm-table>
  </section>
  <section class="pm-site-section" aria-labelledby="faq-title">
    <div class="pm-site-intro">
      <h2 id="faq-title">Questions about billing</h2>
    </div>
    <pm-accordion single class="pm-measure">
      <template each="faqs" as="faq">
        <pm-accordion-item heading="{{faq.question}}">{{faq.answer}}</pm-accordion-item>
      </template>
    </pm-accordion>
  </section>
  <section class="pm-site-section" aria-labelledby="cta-title">
    <div class="pm-cta">
      <h2 id="cta-title">Not sure which plan fits?</h2>
      <p class="pm-lead">Start on Pro for 14 days. You only choose when the trial ends.</p>
      <div class="pm-cluster pm-justify-center">
        <pm-button size="lg" href="/sign-up" icon-end="arrow-right">Start the trial</pm-button>
        <pm-button size="lg" variant="outline" tone="neutral" href="/contact">Talk to sales</pm-button>
      </div>
    </div>
  </section>
</main>
${siteFooter}
</div>`;

export const pricing = definePattern({
  id: 'pricing',
  title: 'Pricing plans',
  category: 'Commerce',
  tags: ['pricing', 'marketing', 'calculator', 'table', 'faq'],
  description: 'Pricing with a monthly or yearly switch and a team-size slider that recalculate every plan, a highlighted plan, a comparison table and questions.',
  source: page,
  data,
  behavior: setup,
});
