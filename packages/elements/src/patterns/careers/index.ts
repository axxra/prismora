import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${siteHeader()}
<main>
  <section class="pm-hero" aria-labelledby="careers-title">
    <span class="pm-eyebrow">Careers</span>
    <h1 id="careers-title" class="pm-display">Do the best work of your career, then go home</h1>
    <p class="pm-lead">We are 64 people building the planning tool product teams keep open. Small teams, real ownership, and evenings that stay yours.</p>
    <div class="pm-cluster pm-justify-center">
      <pm-button size="lg" href="#roles-title" icon-end="arrow-down">See open roles</pm-button>
      <pm-button size="lg" variant="outline" tone="neutral" href="/about">About us</pm-button>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="benefits-title">
    <div class="pm-site-intro">
      <span class="pm-eyebrow">Why Lumen</span>
      <h2 id="benefits-title">What working here is like</h2>
    </div>
    <div class="pm-grid" data-min="lg">
      <template each="benefits" as="benefit">
        <pm-card>
          <div class="pm-feature">
            <span class="pm-feature-icon" data-tone="{{benefit.tone}}"><pm-icon name="{{benefit.icon}}"></pm-icon></span>
            <h3>{{benefit.title}}</h3>
            <p>{{benefit.text}}</p>
          </div>
        </pm-card>
      </template>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="roles-title" data-state="ready" data-ref="region">
    <div class="pm-section-header">
      <div class="pm-stack pm-gap-1">
        <h2 id="roles-title" class="pm-text-3xl pm-heading">Open roles</h2>
        <p class="pm-muted" role="status" data-show="ready empty" data-ref="count">{{roleCount}}</p>
      </div>
    </div>
    <pm-filter-bar label="Search roles" placeholder="Search roles" data-ref="filters">
      <pm-select label="Department" hide-label value="all" options="{{departments}}" data-ref="department"></pm-select>
      <pm-select label="Location" hide-label value="all" options="{{locations}}" data-ref="location"></pm-select>
      <pm-switch label="Remote only" data-ref="remote"></pm-switch>
    </pm-filter-bar>
    <div class="pm-stack">
      <pm-list bordered divided label="Open roles" data-show="ready" data-ref="roles">
        <template each="roles" as="role">
          <pm-list-item interactive icon-end="chevron-right" heading="{{role.title}}" description="{{role.meta}}" value="{{role.id}}" data-id="{{role.id}}">
            <span slot="start" class="pm-feature-icon" data-tone="accent" aria-hidden="true"><pm-icon name="briefcase"></pm-icon></span>
          </pm-list-item>
        </template>
      </pm-list>
      <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Loading roles">
        <pm-skeleton shape="text" lines="2"></pm-skeleton>
        <pm-skeleton shape="text" lines="2"></pm-skeleton>
        <pm-skeleton shape="text" lines="2"></pm-skeleton>
      </div>
      <pm-empty-state data-show="empty" bordered icon="search" heading="No role matches" heading-level="3" description="Try another department or location, or fewer words. New roles open every month.">
        <pm-button variant="outline" tone="neutral" data-action="clear">Clear filters</pm-button>
      </pm-empty-state>
      <pm-alert live data-show="error" tone="danger" heading="The roles could not be loaded">
        Our jobs board did not answer. Your filters are kept.
        <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
      </pm-alert>
    </div>
  </section>
  <section class="pm-site-section" aria-labelledby="cta-title">
    <div class="pm-cta">
      <h2 id="cta-title">Nothing for you today?</h2>
      <p class="pm-lead">Write to us anyway. We keep good letters and answer every one.</p>
      <div class="pm-cluster pm-justify-center">
        <pm-button href="/contact" icon-start="mail">Write to the team</pm-button>
      </div>
    </div>
  </section>
</main>
${siteFooter}
</div>
<pm-drawer heading="Role" side="end" size="lg" data-ref="detail">
  <div class="pm-stack pm-gap-5">
    <p class="pm-lead" data-ref="detail-summary"></p>
    <pm-description-list divided label="About the role">
      <pm-description-item label="Team"><span data-ref="detail-team"></span></pm-description-item>
      <pm-description-item label="Where"><span data-ref="detail-place"></span></pm-description-item>
      <pm-description-item label="Salary"><span data-ref="detail-salary"></span></pm-description-item>
    </pm-description-list>
    <div class="pm-prose">
      <h3>What you will do</h3>
      <ul data-ref="detail-duties"></ul>
      <h3>What you bring</h3>
      <ul data-ref="detail-needs"></ul>
    </div>
    <pm-divider></pm-divider>
    <form class="pm-stack" method="post" novalidate id="apply-form" data-ref="apply">
      <h3 class="pm-section-title">Apply</h3>
      <div class="pm-field-row">
        <pm-input name="name" label="Full name" autocomplete="name" required data-ref="apply-name"></pm-input>
        <pm-input name="email" type="email" label="Email" autocomplete="email" required data-ref="apply-email"></pm-input>
      </div>
      <pm-input name="link" type="url" label="Portfolio or profile" hint="Optional: a link to your work." placeholder="https://" data-ref="apply-link"></pm-input>
      <pm-file-upload name="cv" label="CV" accept=".pdf" max-size="5000000" required data-ref="apply-cv"></pm-file-upload>
      <pm-textarea name="note" label="Why this role?" rows="3" maxlength="600" show-count hint="Optional: a few sentences are plenty." data-ref="apply-note"></pm-textarea>
      <pm-alert live tone="danger" heading="Your application was not sent" data-ref="failed" hidden>Nothing you filled in is lost. Check your connection and try again.</pm-alert>
    </form>
    <pm-result status="success" heading="Application sent" heading-level="3" data-ref="applied" hidden></pm-result>
  </div>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-detail">Close</pm-button>
  <pm-button slot="footer" icon-start="send" type="submit" form="apply-form" data-ref="send">Send application</pm-button>
</pm-drawer>`;

export const careers = definePattern({
  id: 'careers',
  title: 'Careers',
  category: 'Marketing',
  tags: ['marketing', 'jobs', 'filters', 'drawer', 'form', 'states'],
  description: 'Jobs page: benefits, open roles to search and filter by department, place and remote, a job detail drawer with a checked application, and list states.',
  states: ['loading', 'empty', 'error'],
  source: page,
  data,
  behavior: setup,
});
