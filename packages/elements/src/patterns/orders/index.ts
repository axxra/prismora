import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <pm-breadcrumb label="Breadcrumb">
        <pm-breadcrumb-item href="/dashboard">Overview</pm-breadcrumb-item>
        <pm-breadcrumb-item current>Orders</pm-breadcrumb-item>
      </pm-breadcrumb>
      <h1 class="pm-page-title">Orders</h1>
      <p class="pm-text-sm pm-muted">Track, fulfil and refund orders from every channel.</p>
    </div>
    <div class="pm-page-actions">
      <pm-button data-show="ready loading" variant="outline" tone="neutral" icon-start="download" data-action="export">Export</pm-button>
      <pm-button icon-start="plus" data-action="new">New order</pm-button>
    </div>
  </header>
  <div class="pm-bento pm-gap-3" data-show="ready empty">
    <template each="stats" as="stat">
      <pm-card size="sm" data-span="3" data-stat="{{stat.id}}">
        <pm-stat label="{{stat.label}}" value="{{stat.value}}" delta="{{stat.delta}}" trend="{{stat.trend}}" inverse="{{stat.inverse}}" icon="{{stat.icon}}" description="{{stat.note}}"></pm-stat>
      </pm-card>
    </template>
  </div>
  <div class="pm-bento pm-gap-3" data-show="loading" aria-hidden="true">
    <pm-skeleton data-span="3" height="6rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="6rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="6rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="6rem"></pm-skeleton>
  </div>
  <section class="pm-section" aria-label="Order list">
    <div class="pm-filter-bar">
      <pm-segmented label="Status" value="all" size="sm" data-ref="status">
        <template each="statuses" as="status">
          <pm-segment value="{{status.value}}">{{status.label}} <span class="pm-text-xs pm-muted pm-tabular" data-show="ready empty" data-count="{{status.value}}">{{status.count}}</span></pm-segment>
        </template>
      </pm-segmented>
      <div class="pm-filter-group" style="--pm-filter-min: 39rem">
        <pm-input type="search" label="Search orders" hide-label placeholder="Order, customer or city" icon-start="search" size="sm" clearable data-ref="search"></pm-input>
        <pm-select label="Channel" hide-label size="sm" value="all" options="{{channels}}" data-ref="channel"></pm-select>
        <pm-date-picker label="Dates" hide-label range size="sm" placeholder="Any date" data-ref="dates"></pm-date-picker>
        <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="refresh" label="Refresh" data-action="refresh"></pm-button>
      </div>
    </div>
    <pm-data-table data-show="ready" data-ref="table" label="Orders" row-key="id" selectable row-clickable column-picker stack="auto" page-size="10" page-sizes="[10,25,50]" columns="{{columns}}" rows="{{orders}}">
      <span slot="toolbar" class="pm-text-sm pm-muted" role="status" data-ref="summary">{{summary}}</span>
      <pm-button slot="toolbar" variant="link" size="sm" data-action="clear" data-ref="clear" hidden>Clear filters</pm-button>
      <pm-button slot="toolbar" size="sm" variant="soft" icon-start="check" data-action="bulk-paid" data-bulk hidden>Mark as paid</pm-button>
      <pm-button slot="toolbar" size="sm" variant="soft" tone="neutral" icon-start="download" data-action="bulk-export" data-bulk hidden>Export selected</pm-button>
    </pm-data-table>
    <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Loading orders">
      <pm-skeleton shape="text" lines="2"></pm-skeleton>
      <pm-skeleton height="14rem"></pm-skeleton>
      <pm-skeleton shape="text" lines="2"></pm-skeleton>
    </div>
    <pm-empty-state data-show="empty" bordered icon="search" heading="No orders match" heading-level="2" description="Try another status, a wider date range or fewer words.">
      <pm-button variant="outline" tone="neutral" data-action="clear">Clear filters</pm-button>
    </pm-empty-state>
    <pm-alert live data-show="error" tone="danger" heading="Orders could not be loaded">
      The server did not answer. Your filters are kept.
      <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="refresh">Try again</pm-button>
    </pm-alert>
  </section>
</div>`;

const detail = `<div class="pm-stack pm-gap-5">
  <header class="pm-cluster pm-items-start">
    <div class="pm-stack pm-gap-1 pm-grow">
      <h2 class="pm-section-title" data-ref="detail-title">Order</h2>
      <span class="pm-text-sm pm-muted" data-ref="detail-meta"></span>
    </div>
    <pm-badge data-ref="detail-status">Paid</pm-badge>
    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="x" label="Close order" data-action="close-detail"></pm-button>
  </header>
  <div class="pm-cluster">
    <pm-avatar data-ref="detail-avatar" name="Customer"></pm-avatar>
    <div class="pm-stack pm-gap-0 pm-grow">
      <strong data-ref="detail-customer"></strong>
      <span class="pm-text-sm pm-muted" data-ref="detail-email"></span>
    </div>
  </div>
  <pm-description-list divided label="Order details">
    <pm-description-item label="Items"><span data-ref="detail-items"></span></pm-description-item>
    <pm-description-item label="Ships to"><span data-ref="detail-city"></span></pm-description-item>
    <pm-description-item label="Channel"><span data-ref="detail-channel"></span></pm-description-item>
    <pm-description-item label="Total"><strong data-ref="detail-total"></strong></pm-description-item>
  </pm-description-list>
  <pm-timeline label="Order history">
    <pm-timeline-item heading="Order placed" icon="shopping-cart"><span data-ref="detail-placed"></span></pm-timeline-item>
    <pm-timeline-item heading="Payment" icon="credit-card"><span data-ref="detail-payment"></span></pm-timeline-item>
    <pm-timeline-item heading="Delivery" icon="truck"><span data-ref="detail-delivery"></span></pm-timeline-item>
  </pm-timeline>
  <div class="pm-action-bar">
    <pm-button variant="outline" tone="danger" data-action="refund">Refund</pm-button>
    <pm-button data-action="mark-paid">Mark as paid</pm-button>
  </div>
</div>`;

const after = `<pm-dialog heading="New order" description="Create an order by hand, for a sale made by phone or in person." data-ref="new-order">
  <form class="pm-stack" method="post" data-ref="new-form">
    <pm-input name="customer" label="Customer" placeholder="Full name" required></pm-input>
    <pm-input name="email" type="email" label="Email" placeholder="name@example.com" required></pm-input>
    <div class="pm-field-row">
      <pm-number-input name="items" label="Items" value="1" min="1" max="99"></pm-number-input>
      <pm-number-input name="total" label="Total (USD)" value="120" min="1" step="1"></pm-number-input>
    </div>
    <pm-select name="channel" label="Channel" value="Store" options='["Web","App","Store"]'></pm-select>
    <div class="pm-cluster pm-justify-end">
      <pm-button type="button" variant="outline" tone="neutral" data-action="cancel-new">Cancel</pm-button>
      <pm-button type="submit">Create order</pm-button>
    </div>
  </form>
</pm-dialog>`;

export const orders = definePattern({
  id: 'orders',
  title: 'Orders',
  category: 'Application',
  app: true,
  tags: ['table', 'filters', 'bulk actions', 'detail pane', 'states'],
  description: 'Orders with working filters and search, a sortable table with paging and bulk actions, a detail pane, CSV export, and loading, empty and error states.',
  states: ['loading', 'empty', 'error'],
  source: shell('orders', page, { back: '/dashboard', detail: { label: 'Order', content: detail }, after }),
  data,
  behavior: setup,
});
