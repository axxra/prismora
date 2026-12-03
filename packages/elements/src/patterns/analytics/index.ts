import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<header class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Traffic</h1>
    <p class="pm-text-sm pm-muted" data-ref="summary">{{summary}}</p>
  </div>
  <div class="pm-page-actions">
    <pm-switch label="Compare" size="sm" data-ref="compare"></pm-switch>
    <pm-segmented label="Period" value="{{period}}" size="sm" data-ref="period">
      <template each="periodOptions" as="option">
        <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
      </template>
    </pm-segmented>
    <pm-button variant="outline" tone="neutral" size="sm" icon-start="download" data-action="export">Export</pm-button>
  </div>
</header>
<div class="pm-stack pm-gap-4" data-state="ready" data-ref="region">
  <div class="pm-bento pm-gap-4" data-show="ready">
    <template each="kpis" as="kpi">
      <pm-card size="sm" data-span="3" data-kpi="{{kpi.id}}">
        <pm-stat label="{{kpi.label}}" value="{{kpi.value}}" delta="{{kpi.delta}}" trend="{{kpi.trend}}" inverse="{{kpi.inverse}}" icon="{{kpi.icon}}">
          <pm-sparkline type="area" tone="{{kpi.tone}}" label="{{kpi.label}} trend" values="{{kpi.spark}}"></pm-sparkline>
        </pm-stat>
      </pm-card>
    </template>
    <pm-card data-span="8" heading="Visitors" description="New and returning">
      <pm-chart type="line" label="New and returning visitors" height="260" labels="{{labels}}" series="{{visitorSeries}}" data-ref="visitors"></pm-chart>
    </pm-card>
    <pm-card data-span="4" heading="Sources" description="Select a slice to filter the pages">
      <pm-chart type="donut" label="Visits by source" height="200" labels="{{sourceLabels}}" values="{{sources}}" data-ref="sources"></pm-chart>
    </pm-card>
    <pm-card data-span="8" heading="Top pages">
      <pm-data-table label="Top pages" row-key="page" stack="auto" page-size="6" columns="{{pageColumns}}" rows="{{pages}}" data-ref="pages">
        <pm-select slot="toolbar" label="Source" hide-label size="sm" value="all" options="{{sourceOptions}}" data-ref="source"></pm-select>
        <pm-input slot="toolbar" type="search" label="Search pages" hide-label placeholder="Search pages" icon-start="search" size="sm" clearable data-ref="search"></pm-input>
        <span slot="toolbar" class="pm-text-sm pm-muted" role="status" data-ref="page-count">16 pages</span>
      </pm-data-table>
    </pm-card>
    <pm-card data-span="4" heading="Sign-up funnel" description="From a visit to a paying customer">
      <ol class="pm-stack pm-gap-4" role="list" data-ref="funnel">
        <template each="funnel" as="step">
          <li class="pm-stack pm-gap-1">
            <div class="pm-cluster">
              <span class="pm-weight-medium pm-grow">{{step.label}}</span>
              <span class="pm-tabular pm-weight-medium">{{step.value}}</span>
            </div>
            <pm-progress label="{{step.label}}" hide-label value="{{step.share}}"></pm-progress>
            <span class="pm-text-xs pm-muted">{{step.note}}</span>
          </li>
        </template>
      </ol>
    </pm-card>
    <pm-card data-span="6" heading="Devices">
      <pm-chart type="bar" label="Visits by device" height="220" hide-legend labels="{{deviceLabels}}" values="{{devices}}" data-ref="devices"></pm-chart>
    </pm-card>
    <pm-card data-span="6" heading="Countries" description="Share of all visitors">
      <ul class="pm-stack pm-gap-3" role="list" data-ref="countries">
        <template each="countries" as="country">
          <li class="pm-stack pm-gap-1">
            <div class="pm-cluster">
              <span class="pm-badge" data-tone="neutral" aria-hidden="true">{{country.code}}</span>
              <span class="pm-grow">{{country.name}}</span>
              <span class="pm-tabular pm-text-sm pm-muted">{{country.visitors}}</span>
            </div>
            <pm-progress label="{{country.name}}" hide-label size="sm" tone="secondary" value="{{country.share}}" max="40"></pm-progress>
          </li>
        </template>
      </ul>
    </pm-card>
  </div>
  <div class="pm-bento pm-gap-4" data-show="loading" role="status" aria-label="Loading traffic">
    <pm-skeleton data-span="3" height="7.5rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7.5rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7.5rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7.5rem"></pm-skeleton>
    <pm-skeleton data-span="8" height="21rem"></pm-skeleton>
    <pm-skeleton data-span="4" height="21rem"></pm-skeleton>
  </div>
  <pm-empty-state data-show="empty" bordered icon="bar-chart" heading="No visits recorded yet" heading-level="2" description="Add the tracking snippet to your site. The first numbers appear within a minute of the first visit.">
    <pm-button href="/settings" icon-start="code">Get the snippet</pm-button>
  </pm-empty-state>
  <pm-alert data-show="error" tone="danger" heading="Traffic could not be loaded">
    The analytics service did not answer.
    <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
  </pm-alert>
</div>`;

export const analytics = definePattern({
  id: 'analytics',
  title: 'Traffic analytics',
  category: 'Application',
  app: true,
  tags: ['analytics', 'chart', 'funnel', 'table', 'states'],
  description: 'Traffic with a period switch and comparison, visitors and sources charts, a sign-up funnel, countries, and a top pages table filtered by source.',
  states: ['loading', 'empty', 'error'],
  source: shell('analytics', page, { search: 'Search pages…' }),
  data,
  behavior: setup,
});
