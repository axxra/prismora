import { storeFooter, storeHeader } from '../store';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${storeHeader('{{cart}}')}
<main class="pm-site-section" data-space="sm">
  <div class="pm-page-header">
    <div>
      <pm-breadcrumb label="Breadcrumb">
        <pm-breadcrumb-item href="/">Shop</pm-breadcrumb-item>
        <pm-breadcrumb-item current>Order {{order}}</pm-breadcrumb-item>
      </pm-breadcrumb>
      <div class="pm-cluster">
        <h1 class="pm-page-title" data-ref="headline">{{headline}}</h1>
        <pm-badge tone="info" data-ref="status">{{status}}</pm-badge>
      </div>
      <p class="pm-muted">Order {{order}} · {{window}}</p>
    </div>
    <div class="pm-page-actions">
      <pm-button variant="outline" tone="neutral" icon-start="message-circle" href="/help">Contact us</pm-button>
      <pm-button icon-start="refresh" data-action="refresh">Refresh</pm-button>
    </div>
  </div>
  <pm-card>
    <pm-steps label="Delivery progress" current="{{current}}" data-ref="steps">
      <template each="steps" as="step">
        <pm-step label="{{step.label}}" description="{{step.description}}"></pm-step>
      </template>
    </pm-steps>
  </pm-card>
  <div class="pm-split" data-side="end" style="--pm-side: 22rem">
    <section class="pm-stack" aria-labelledby="history-title">
      <h2 id="history-title" class="pm-section-title">Tracking history</h2>
      <div class="pm-stack" data-state="ready" data-ref="region">
        <pm-card data-show="ready">
          <pm-timeline label="Scans of your parcel" data-ref="timeline">
            <template each="events" as="e">
              <pm-timeline-item heading="{{e.heading}}" time="{{e.time}}" datetime="{{e.datetime}}" icon="{{e.icon}}">{{e.place}}</pm-timeline-item>
            </template>
          </pm-timeline>
        </pm-card>
        <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Asking the carrier for news">
          <pm-skeleton shape="text" lines="2"></pm-skeleton>
          <pm-skeleton height="12rem"></pm-skeleton>
        </div>
        <pm-alert live data-show="error" tone="danger" heading="The carrier did not answer">
          The last scans we have are kept. Try again in a moment.
          <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
        </pm-alert>
      </div>
    </section>
    <aside class="pm-stack" aria-label="Delivery details">
      <pm-card size="sm">
        <div class="pm-stack pm-gap-2">
          <div class="pm-art" data-tone="info" role="img" aria-label="{{map}}" data-ref="map"><pm-icon name="map"></pm-icon></div>
          <span class="pm-cluster pm-gap-2 pm-text-sm"><pm-icon name="map-pin"></pm-icon><span data-ref="place">{{place}}</span></span>
        </div>
      </pm-card>
      <pm-card heading="Delivery">
        <div class="pm-stack">
          <pm-description-list label="Delivery" style="--pm-dl-label: 5.5rem">
            <pm-description-item label="Carrier">{{carrier}}</pm-description-item>
            <pm-description-item label="Tracking"><span class="pm-cluster pm-gap-1"><code>{{tracking}}</code><pm-copy-button value="{{tracking}}" label="Copy the tracking number" size="xs" variant="ghost"></pm-copy-button></span></pm-description-item>
            <pm-description-item label="Window">{{window}}</pm-description-item>
            <pm-description-item label="Address">{{address}}</pm-description-item>
            <pm-description-item label="Leave it"><span data-ref="delivery">To my door</span></pm-description-item>
          </pm-description-list>
          <pm-switch data-ref="notify">Text me when it is close</pm-switch>
          <pm-button variant="outline" tone="neutral" icon-start="edit" data-action="change">Change delivery</pm-button>
        </div>
      </pm-card>
      <pm-card heading="In this order">
        <div class="pm-stack">
          <pm-list label="Items in the order" divided>
            <template each="items" as="item">
              <pm-list-item heading="{{item.name}}" description="{{item.variant}}">
                <div slot="start" class="pm-art" data-size="sm" data-tone="{{item.tone}}" aria-hidden="true"><pm-icon name="{{item.icon}}"></pm-icon></div>
                <span slot="end" class="pm-tabular">{{item.price}}</span>
              </pm-list-item>
            </template>
          </pm-list>
          <div class="pm-cluster pm-justify-between pm-text-sm"><span class="pm-muted">Delivery</span><span class="pm-tabular">{{shipping}}</span></div>
          <div class="pm-cluster pm-justify-between pm-weight-semibold"><span>Paid</span><span class="pm-tabular">{{total}}</span></div>
        </div>
      </pm-card>
    </aside>
  </div>
</main>
${storeFooter}
</div>
<pm-dialog heading="Change delivery" description="The driver gets the change at once." data-ref="change-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="change-form">
    <pm-radio-group name="place" label="Where should we leave it?" value="{{delivery}}" data-ref="choice">
      <template each="deliveries" as="option">
        <pm-radio value="{{option.value}}" description="{{option.description}}">{{option.label}}</pm-radio>
      </template>
    </pm-radio-group>
    <pm-input name="detail" label="Neighbour’s house number and name" data-ref="detail" hidden></pm-input>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-change">Cancel</pm-button>
  <pm-button slot="footer" data-action="save-change">Save</pm-button>
</pm-dialog>`;

export const tracking = definePattern({
  id: 'tracking',
  title: 'Order tracking',
  category: 'Commerce',
  tags: ['store', 'order', 'tracking', 'delivery', 'timeline', 'steps', 'states'],
  description: 'Where an order is: delivery steps, a map, the carrier’s scans, a copyable tracking number, delivery changes, text alerts, loading and error states.',
  states: ['loading', 'error'],
  source: page,
  data,
  behavior: setup,
});
