import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<header class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Reports</h1>
    <p class="pm-text-sm pm-muted" data-ref="summary">{{summary}}</p>
  </div>
  <div class="pm-page-actions">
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
        <pm-stat label="{{kpi.label}}" value="{{kpi.value}}" delta="{{kpi.delta}}" trend="{{kpi.trend}}" inverse="{{kpi.inverse}}" icon="{{kpi.icon}}" description="{{kpi.note}}"></pm-stat>
      </pm-card>
    </template>
    <pm-card data-span="8" heading="Revenue and margin" description="Revenue in bars, gross margin on the right axis">
      <pm-chart type="combo" label="Revenue and gross margin" height="260" labels="{{labels}}" series="{{combo}}" data-ref="combo"></pm-chart>
    </pm-card>
    <pm-card data-span="4" heading="Revenue target" description="Share of the period's target reached">
      <pm-chart type="gauge" label="Revenue target reached" labels="{{targetLabel}}" values="{{target}}" value-suffix="%" min="0" max="100" data-ref="gauge"></pm-chart>
    </pm-card>
    <pm-card data-span="4" heading="Revenue by channel">
      <pm-chart type="donut" label="Revenue by channel" value-prefix="$" labels="{{channelLabels}}" values="{{channels}}" data-ref="channels"></pm-chart>
    </pm-card>
    <pm-card data-span="8" heading="Checkout funnel" description="From a visit to a payment">
      <pm-chart type="funnel" label="Checkout funnel" labels="{{funnelSteps}}" values="{{funnel}}" data-ref="funnel"></pm-chart>
    </pm-card>
    <pm-card data-span="12" heading="When orders come in" description="Orders by weekday and time of day">
      <pm-chart type="heatmap" label="Orders by weekday and time of day" labels="{{hours}}" series="{{heat}}" data-ref="heat"></pm-chart>
    </pm-card>
  </div>
  <div class="pm-bento pm-gap-4" data-show="loading" role="status" aria-label="Loading reports">
    <pm-skeleton data-span="3" height="7rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7rem"></pm-skeleton>
    <pm-skeleton data-span="8" height="20rem"></pm-skeleton>
    <pm-skeleton data-span="4" height="20rem"></pm-skeleton>
  </div>
  <pm-empty-state data-show="empty" bordered icon="bar-chart" heading="No sales in this period" heading-level="2" description="Reports fill in as soon as the first order is paid. Try a longer period.">
    <pm-button variant="outline" tone="neutral" data-action="longer">Show 12 months</pm-button>
  </pm-empty-state>
</div>`;

export const reports = definePattern({
  id: 'reports',
  title: 'Reports',
  category: 'Application',
  app: true,
  tags: ['analytics', 'chart', 'funnel', 'heat map', 'gauge', 'states'],
  description: 'Sales reports with a period switch: revenue and margin on two axes, a target gauge, a checkout funnel, channels and a heat map of order times.',
  states: ['loading', 'empty'],
  source: shell(undefined, page, { search: 'Search…' }),
  data,
  behavior: setup,
});
