import { displayControls, displayDrawer } from '../display-settings';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

/**
 * The page alone: no sidebar, no app bar. Put the `<main>` content in your own layout's content area (or keep the
 * `<main>` if your layout has none) and remove the display settings, which your shell has already.
 */
const page = `<div class="pm-stack pm-gap-0">
<main class="pm-site-section" data-space="sm" style="--pm-gap: var(--pm-space-6)" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <pm-breadcrumb label="Breadcrumb">
        <pm-breadcrumb-item href="/settings">Settings</pm-breadcrumb-item>
        <pm-breadcrumb-item current>Usage</pm-breadcrumb-item>
      </pm-breadcrumb>
      <h1 class="pm-page-title">Usage</h1>
      <p class="pm-text-sm pm-muted">{{plan}} plan · <span data-ref="period-label">{{periodLabel}}</span></p>
    </div>
    <div class="pm-page-actions">
      <pm-button data-show="ready loading" variant="outline" tone="neutral" icon-start="download" data-action="export">Export</pm-button>
      <pm-button variant="ghost" tone="neutral" icon icon-start="refresh" label="Refresh" data-action="refresh"></pm-button>
      ${displayControls('', 'md')}
    </div>
  </header>
  <pm-segmented label="Period" value="{{period}}" data-ref="period">
    <pm-segment value="month">This month</pm-segment>
    <pm-segment value="last">Last month</pm-segment>
    <pm-segment value="quarter">Last 3 months</pm-segment>
  </pm-segmented>
  <div class="pm-stack pm-gap-6">
    <pm-alert data-show="ready" tone="warning" heading="Check the limits of your plan" data-ref="warning">
      <span data-ref="warning-text">{{warning}}</span>
      <pm-button slot="actions" size="sm" variant="outline" tone="warning" href="/billing">See plans</pm-button>
    </pm-alert>
    <div class="pm-bento pm-gap-3" data-show="ready">
      <template each="meters" as="meter">
        <pm-card size="sm" data-span="3">
          <pm-meter label="{{meter.label}}" value="{{meter.value}}" low="80" high="95" optimum="0" value-text="{{meter.text}}" data-meter="{{meter.key}}"></pm-meter>
        </pm-card>
      </template>
      <pm-card data-span="8">
        <div class="pm-stack">
          <div class="pm-section-header">
            <h2 class="pm-section-title">API requests</h2>
            <span class="pm-text-sm pm-muted" data-ref="chart-note">Requests per day</span>
          </div>
          <pm-chart type="bar" label="API requests" height="240" hide-legend labels="{{chartLabels}}" values="{{chartValues}}" data-ref="chart"></pm-chart>
        </div>
      </pm-card>
      <pm-card data-span="4">
        <div class="pm-stack pm-gap-2">
          <h2 class="pm-section-title">Over the plan</h2>
          <p class="pm-text-3xl pm-weight-semibold pm-tabular" data-ref="estimate">{{estimate}}</p>
          <p class="pm-text-sm pm-muted">An estimate of what use beyond the plan adds to the next invoice. Requests, storage and runs are charged per unit once a quota is used up.</p>
        </div>
        <pm-button slot="footer" variant="link" icon-end="arrow-right" href="/billing">Billing and invoices</pm-button>
      </pm-card>
    </div>
    <section class="pm-section" data-show="ready" aria-labelledby="projects-title">
      <h2 class="pm-section-title" id="projects-title">By project</h2>
      <pm-data-table label="Usage by project" row-key="project" stack="auto" columns="{{projectColumns}}" rows="{{projects}}" data-ref="table"></pm-data-table>
    </section>
    <div class="pm-stack" data-show="loading" role="status" aria-label="Loading usage">
      <pm-skeleton height="5rem"></pm-skeleton>
      <pm-skeleton height="16rem"></pm-skeleton>
      <pm-skeleton shape="text" lines="4"></pm-skeleton>
    </div>
    <pm-empty-state data-show="empty" bordered icon="bar-chart" heading="No usage yet" heading-level="2" description="Requests, storage and runs show here from the first call to the API.">
      <pm-button variant="outline" tone="neutral" href="/docs">Read the quick start</pm-button>
    </pm-empty-state>
    <pm-alert live data-show="error" tone="danger" heading="Usage could not be loaded">
      The metering service did not answer. Your plan is not affected.
      <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
    </pm-alert>
  </div>
</main>
</div>
${displayDrawer}`;

export const usage = definePattern({
  id: 'usage',
  title: 'Usage (page only)',
  category: 'Application',
  tags: ['no shell', 'page only', 'meters', 'chart', 'table', 'states'],
  description: 'Usage against plan limits, without the app shell, for apps that have their own: meters, a warning, a chart, cost by project, export and states.',
  states: ['loading', 'empty', 'error'],
  source: page,
  data,
  behavior: setup,
});
