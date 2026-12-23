import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <h1 class="pm-page-title">Welcome back, Ada</h1>
      <p class="pm-text-sm pm-muted" data-show="ready" data-ref="summary">{{summary}}</p>
      <pm-skeleton data-show="loading" shape="text" width="18rem"></pm-skeleton>
    </div>
    <div class="pm-page-actions">
      <pm-segmented label="Period" value="{{period}}" size="sm" data-ref="period">
        <template each="periodOptions" as="option">
          <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
        </template>
      </pm-segmented>
      <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="refresh" label="Refresh" data-action="refresh"></pm-button>
      <pm-button data-show="ready loading" variant="outline" tone="neutral" size="sm" icon-start="download" data-action="export">Export</pm-button>
    </div>
  </header>
  <div class="pm-bento pm-gap-4" data-show="ready">
    <template each="kpis" as="kpi">
      <pm-card size="sm" data-span="3" data-kpi="{{kpi.id}}">
        <pm-stat label="{{kpi.label}}" value="{{kpi.value}}" delta="{{kpi.delta}}" trend="{{kpi.trend}}" inverse="{{kpi.inverse}}" icon="{{kpi.icon}}" description="{{kpi.note}}">
          <pm-sparkline type="area" tone="{{kpi.tone}}" label="{{kpi.label}} trend" values="{{kpi.spark}}"></pm-sparkline>
        </pm-stat>
      </pm-card>
    </template>
    <pm-card data-span="8">
      <div slot="header" class="pm-cluster pm-grow">
        <div class="pm-stack pm-gap-1 pm-grow">
          <h2 class="pm-section-title" data-ref="chart-title">Revenue</h2>
          <span class="pm-text-sm pm-muted" data-ref="chart-note">Last 30 days</span>
        </div>
        <pm-segmented label="Metric" value="revenue" size="sm" data-ref="metric">
          <pm-segment value="revenue">Revenue</pm-segment>
          <pm-segment value="orders">Orders</pm-segment>
        </pm-segmented>
      </div>
      <pm-chart type="area" label="Revenue" value-prefix="$" height="260" hide-legend labels="{{labels}}" values="{{revenue}}" data-ref="chart"></pm-chart>
    </pm-card>
    <pm-card data-span="4" heading="Sales by channel" description="Where the revenue came from">
      <pm-chart type="donut" label="Revenue by channel" value-prefix="$" height="200" labels="{{channels.labels}}" values="{{channels.values}}" data-ref="channels"></pm-chart>
    </pm-card>
    <pm-card data-span="8" heading="Recent orders">
      <pm-data-table label="Recent orders" row-key="id" stack="auto" columns="{{orderColumns}}" rows="{{recentOrders}}" data-ref="orders"></pm-data-table>
      <pm-button slot="footer" variant="link" size="sm" href="/orders" icon-end="arrow-right">All orders</pm-button>
    </pm-card>
    <pm-card data-span="4" heading="Top products" description="By revenue">
      <ul class="pm-stack pm-gap-4" role="list" data-ref="products">
        <template each="products" as="product">
          <li class="pm-stack pm-gap-1">
            <div class="pm-cluster">
              <span class="pm-weight-medium pm-grow">{{product.name}}</span>
              <span class="pm-tabular pm-weight-medium">{{product.revenue}}</span>
            </div>
            <pm-progress label="{{product.name}}: share of revenue" hide-label size="sm" value="{{product.share}}" max="30"></pm-progress>
            <span class="pm-text-xs pm-muted">{{product.category}} · {{product.sold}}</span>
          </li>
        </template>
      </ul>
    </pm-card>
    <pm-card data-span="4">
      <div slot="header" class="pm-cluster pm-grow">
        <h2 class="pm-section-title pm-grow">Needs attention</h2>
        <pm-badge tone="danger" data-ref="task-count">{{taskCount}}</pm-badge>
      </div>
      <ul class="pm-stack pm-gap-3" role="list" data-ref="tasks">
        <template each="tasks" as="task">
          <li class="pm-cluster pm-items-start" data-task="{{task.id}}">
            <span class="pm-badge" data-tone="{{task.tone}}" aria-hidden="true"><pm-icon name="{{task.icon}}"></pm-icon></span>
            <div class="pm-stack pm-gap-1 pm-grow">
              <a class="pm-weight-medium" href="{{task.href}}">{{task.title}}</a>
              <span class="pm-text-sm pm-muted">{{task.note}}</span>
            </div>
            <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="check" label="Mark as done: {{task.title}}" data-action="done" data-id="{{task.id}}"></pm-button>
          </li>
        </template>
      </ul>
      <p class="pm-text-sm pm-muted" data-ref="tasks-clear" hidden>Nothing needs you right now.</p>
    </pm-card>
    <pm-card data-span="4" heading="Quarter goals" description="October to December">
      <div class="pm-stack pm-gap-4">
        <template each="goals" as="goal">
          <div class="pm-stack pm-gap-1">
            <pm-progress label="{{goal.label}}" value="{{goal.value}}" tone="{{goal.tone}}" show-value></pm-progress>
            <span class="pm-text-xs pm-muted">{{goal.target}}</span>
          </div>
        </template>
      </div>
    </pm-card>
    <pm-card data-span="4" heading="Activity">
      <pm-timeline label="Recent activity">
        <template each="activity" as="event">
          <pm-timeline-item heading="{{event.heading}}" time="{{event.time}}" tone="{{event.tone}}" icon="{{event.icon}}">{{event.text}}</pm-timeline-item>
        </template>
      </pm-timeline>
    </pm-card>
  </div>
  <div class="pm-bento pm-gap-4" data-show="loading" role="status" aria-label="Loading the overview">
    <pm-skeleton data-span="3" height="7.5rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7.5rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7.5rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="7.5rem"></pm-skeleton>
    <pm-skeleton data-span="8" height="21rem"></pm-skeleton>
    <pm-skeleton data-span="4" height="21rem"></pm-skeleton>
  </div>
  <pm-empty-state data-show="empty" bordered icon="bar-chart" heading="No sales in this period yet" heading-level="2" description="Numbers appear here as soon as the first order comes in. Share your shop or add a product to get started.">
    <pm-button href="/orders" icon-start="plus">Create an order</pm-button>
    <pm-button variant="outline" tone="neutral" data-action="longer">Show 12 months</pm-button>
  </pm-empty-state>
  <pm-alert live data-show="error" tone="danger" heading="The overview could not be loaded">
    The server did not answer. Nothing was changed.
    <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="refresh">Try again</pm-button>
  </pm-alert>
</div>`;

export const dashboard = definePattern({
  id: 'dashboard',
  title: 'Overview dashboard',
  category: 'Application',
  app: true,
  tags: ['dashboard', 'chart', 'kpi', 'table'],
  description: 'Overview with a period switch that recalculates the page: KPI trends, revenue chart, channels, top products, recent orders, tasks and goals.',
  states: ['loading', 'empty', 'error'],
  source: shell('dashboard', page),
  data,
  behavior: setup,
});
