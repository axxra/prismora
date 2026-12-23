import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <pm-breadcrumb label="Breadcrumb">
        <pm-breadcrumb-item href="/dashboard">Overview</pm-breadcrumb-item>
        <pm-breadcrumb-item href="/orders">Orders</pm-breadcrumb-item>
        <pm-breadcrumb-item current>{{order.id}}</pm-breadcrumb-item>
      </pm-breadcrumb>
      <div class="pm-cluster">
        <h1 class="pm-page-title">Order {{order.id}}</h1>
        <pm-badge data-show="ready" tone="success" data-ref="payment">{{order.payment}}</pm-badge>
        <pm-badge data-show="ready" tone="warning" data-ref="fulfilment">{{order.fulfilment}}</pm-badge>
      </div>
      <p class="pm-text-sm pm-muted" data-show="ready">{{order.placed}}</p>
      <pm-skeleton data-show="loading" shape="text" width="18rem"></pm-skeleton>
    </div>
    <div class="pm-page-actions" data-show="ready">
      <pm-button variant="outline" tone="neutral" icon-start="printer" href="/invoices/{{order.invoice}}">Invoice</pm-button>
      <pm-button variant="outline" tone="danger" icon-start="rotate-ccw" data-action="refund" data-ref="refund">Refund</pm-button>
      <pm-button icon-start="truck" data-action="ship" data-ref="ship">Mark as shipped</pm-button>
    </div>
  </header>
  <pm-alert live tone="neutral" icon="rotate-ccw" heading="This order was refunded" data-ref="refunded" hidden>
    <span data-ref="refunded-text">The money is on its way back to the customer.</span>
  </pm-alert>
  <div class="pm-split" data-side="end" data-show="ready">
    <div class="pm-stack pm-gap-4">
      <pm-card heading="Items" description="{{itemCount}}">
        <pm-table label="Items in this order" stack="auto" columns="{{columns}}" rows="{{items}}" data-ref="items"></pm-table>
        <dl class="pm-stack pm-gap-2 pm-text-sm" aria-label="Totals">
          <template each="totals" as="line">
            <div class="pm-cluster pm-justify-between"><dt class="pm-muted">{{line.label}}</dt><dd class="pm-tabular">{{line.value}}</dd></div>
          </template>
        </dl>
        <hr class="pm-divider">
        <dl aria-label="Amount to pay">
          <div class="pm-cluster pm-justify-between pm-text-lg"><dt class="pm-weight-semibold">Total</dt><dd class="pm-tabular pm-weight-semibold" data-ref="total">{{total}}</dd></div>
        </dl>
      </pm-card>
      <pm-card heading="History" description="Everything that happened to this order, and notes for your team.">
        <form class="pm-stack pm-gap-3" method="post" novalidate data-ref="note-form">
          <pm-textarea name="note" label="Add a note" placeholder="Visible to your team only" rows="2" maxlength="500" required data-ref="note"></pm-textarea>
          <div class="pm-cluster pm-justify-end">
            <pm-button type="submit" variant="outline" tone="neutral" icon-start="plus">Add note</pm-button>
          </div>
        </form>
        <pm-timeline label="Order history" data-ref="history">
          <template each="history" as="event">
            <pm-timeline-item heading="{{event.heading}}" time="{{event.time}}" tone="{{event.tone}}" icon="{{event.icon}}">{{event.text}}</pm-timeline-item>
          </template>
        </pm-timeline>
      </pm-card>
    </div>
    <div class="pm-stack pm-gap-4">
      <pm-card heading="Customer">
        <div class="pm-cluster">
          <pm-avatar name="{{customer.name}}"></pm-avatar>
          <div class="pm-stack pm-gap-0 pm-grow">
            <a href="/customer"><strong>{{customer.name}}</strong></a>
            <span class="pm-text-sm pm-muted">{{customer.orders}}</span>
          </div>
        </div>
        <pm-description-list layout="vertical" label="Contact">
          <pm-description-item label="Email">
            <span class="pm-cluster pm-gap-1"><a href="mailto:{{customer.email}}">{{customer.email}}</a><pm-copy-button size="sm" value="{{customer.email}}" label="Copy email"></pm-copy-button></span>
          </pm-description-item>
          <pm-description-item label="Phone">{{customer.phone}}</pm-description-item>
        </pm-description-list>
      </pm-card>
      <pm-card heading="Shipping">
        <pm-description-list layout="vertical" label="Shipping">
          <pm-description-item label="Address">
            <p class="pm-stack pm-gap-0">
              <span>{{shipping.name}}</span>
              <template each="shipping.lines" as="line">
                <span>{{line}}</span>
              </template>
            </p>
          </pm-description-item>
          <pm-description-item label="Method">{{shipping.method}}</pm-description-item>
          <pm-description-item label="Tracking"><span data-ref="tracking">Not shipped yet</span></pm-description-item>
        </pm-description-list>
      </pm-card>
      <pm-card heading="Payment">
        <pm-description-list layout="vertical" label="Payment">
          <pm-description-item label="Card"><span class="pm-cluster pm-gap-2"><pm-icon name="credit-card"></pm-icon>{{card}}</span></pm-description-item>
          <pm-description-item label="Status"><span data-ref="payment-text">Paid in full on 2 December</span></pm-description-item>
          <pm-description-item label="Invoice"><a href="/invoices/{{order.invoice}}">{{order.invoice}}</a></pm-description-item>
        </pm-description-list>
      </pm-card>
    </div>
  </div>
  <div class="pm-split" data-side="end" data-show="loading" role="status" aria-label="Loading the order">
    <pm-card><pm-skeleton shape="text" lines="2"></pm-skeleton><pm-skeleton height="12rem"></pm-skeleton></pm-card>
    <pm-card><pm-skeleton shape="text" lines="5"></pm-skeleton></pm-card>
  </div>
  <pm-alert live data-show="error" tone="danger" heading="This order could not be loaded">
    The server did not answer. Nothing was changed.
    <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
  </pm-alert>
</div>`;

const after = `<pm-dialog heading="Mark as shipped" description="The customer gets an email with the tracking link." data-ref="ship-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="ship-form">
    <div class="pm-field-row">
      <pm-select name="carrier" label="Carrier" value="UPS" options="{{carriers}}" data-ref="carrier"></pm-select>
      <pm-input name="tracking" label="Tracking number" placeholder="1Z 999 AA1 0123 4567 84" required data-ref="tracking-number"></pm-input>
    </div>
    <pm-checkbox name="notify" label="Email the customer" checked data-ref="notify"></pm-checkbox>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-ship">Cancel</pm-button>
  <pm-button slot="footer" icon-start="truck" data-action="save-ship">Mark as shipped</pm-button>
</pm-dialog>`;

export const orderDetail = definePattern({
  id: 'order-detail',
  title: 'Order detail',
  category: 'Application',
  app: true,
  tags: ['detail page', 'table', 'timeline', 'notes', 'form', 'states'],
  description: 'One order: items and totals, customer, shipping and payment, a history with team notes, shipping with tracking, a checked refund, loading and error states.',
  states: ['loading', 'error'],
  source: shell('orders', page, { back: '/orders', after }),
  data,
  behavior: setup,
});
