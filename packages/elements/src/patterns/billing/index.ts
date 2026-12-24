import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<pm-alert tone="warning" icon="credit-card" heading="Your card expires this month" data-ref="expiring">
  Update it to keep your plan after {{card.expires}}.
  <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="card">Update card</pm-button>
</pm-alert>
<pm-alert live tone="danger" heading="Your plan ends on {{renews}}" data-ref="ending" hidden>
  After that the workspace moves to Starter. Nothing is deleted.
  <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="keep-plan">Keep the plan</pm-button>
</pm-alert>
<div class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Billing</h1>
    <p class="pm-text-sm pm-muted">Your plan, how you pay, and your invoices.</p>
  </div>
</div>
<div class="pm-grid pm-items-start" data-min="lg" data-fit>
  <pm-card>
    <div class="pm-stack pm-gap-5">
      <div class="pm-cluster pm-items-start">
        <div class="pm-stack pm-gap-1 pm-grow">
          <h2 class="pm-section-title"><span data-ref="plan-name">{{planName}}</span> plan</h2>
          <p class="pm-text-sm pm-muted" data-ref="each">{{each}}</p>
        </div>
        <pm-badge tone="success" data-ref="plan-state">Active</pm-badge>
      </div>
      <div class="pm-field-row">
        <pm-segmented label="Billing period" value="{{subscription.period}}" data-ref="period">
          <pm-segment value="monthly">Monthly</pm-segment>
          <pm-segment value="yearly">Yearly</pm-segment>
        </pm-segmented>
        <pm-number-input label="Seats" min="{{seatsMin}}" max="500" value="{{seats}}" hint="{{seatsMin}} are in use." data-ref="seats"></pm-number-input>
      </div>
      <p class="pm-cluster pm-items-baseline"><strong class="pm-text-2xl pm-tabular" data-ref="total">{{total}}</strong></p>
      <div class="pm-stack pm-gap-3">
        <template each="usage" as="use">
          <pm-meter label="{{use.label}}" value="{{use.value}}" max="{{use.max}}" value-text="{{use.text}}" data-usage="{{use.id}}"></pm-meter>
        </template>
      </div>
      <div class="pm-cluster">
        <pm-button data-action="plan">Change plan</pm-button>
        <pm-button variant="ghost" tone="danger" data-action="cancel-plan" data-ref="cancel-plan">Cancel plan</pm-button>
      </div>
    </div>
  </pm-card>
  <pm-card heading="Payment and details">
    <pm-description-list divided label="Payment and details">
      <pm-description-item label="Card"><span class="pm-cluster pm-gap-2"><span data-ref="card-text">{{cardText}}</span><pm-badge tone="warning" data-ref="card-expires">Expires {{card.expires}}</pm-badge></span></pm-description-item>
      <pm-description-item label="Billing email"><span data-ref="detail-email">{{details.email}}</span></pm-description-item>
      <pm-description-item label="Company"><span data-ref="detail-company">{{details.company}}</span></pm-description-item>
      <pm-description-item label="Tax number"><span data-ref="detail-tax">{{details.taxId}}</span></pm-description-item>
      <pm-description-item label="Next invoice"><span data-ref="next">{{renews}}</span></pm-description-item>
    </pm-description-list>
    <pm-button slot="footer" size="sm" variant="outline" tone="neutral" icon-start="credit-card" data-action="card">Update card</pm-button>
    <pm-button slot="footer" size="sm" variant="outline" tone="neutral" icon-start="edit" data-action="details">Edit details</pm-button>
  </pm-card>
</div>
<pm-card heading="Invoices" description="Select a row to see an invoice.">
  <pm-data-table label="Invoices" row-key="id" row-clickable stack="auto" page-size="6" columns="{{invoiceColumns}}" rows="{{invoices}}" empty-text="No invoices in this year." data-ref="invoices">
    <div slot="toolbar" class="pm-filter-bar">
      <pm-select label="Year" hide-label size="sm" options="{{years}}" value="all" data-ref="year"></pm-select>
      <pm-button size="sm" variant="outline" tone="neutral" icon-start="download" data-action="export">Download the list</pm-button>
    </div>
  </pm-data-table>
</pm-card>`;

const dialogs = `<pm-dialog heading="Change plan" description="The change applies at once; the price follows your seats and billing period." data-ref="plan-dialog">
  <pm-radio-group label="Plan" variant="card" value="{{subscription.plan}}" data-ref="plan">
    <template each="plans" as="plan">
      <pm-radio value="{{plan.value}}" description="{{plan.description}}">{{plan.label}}</pm-radio>
    </template>
  </pm-radio-group>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-plan">Cancel</pm-button>
  <pm-button slot="footer" data-action="save-plan">Change plan</pm-button>
</pm-dialog>
<pm-dialog heading="Update card" description="A demo: any number that passes the card check is accepted. Try 4111 1111 1111 1111." data-ref="card-dialog">
  <form class="pm-stack" method="post" novalidate id="card-form" data-ref="card-form">
    <pm-input label="Name on the card" autocomplete="cc-name" value="{{card.name}}" required data-ref="card-name"></pm-input>
    <pm-input label="Card number" inputmode="numeric" autocomplete="cc-number" mask="9999 9999 9999 9999 999" placeholder="1234 1234 1234 1234" icon-start="credit-card" required data-ref="card-number"></pm-input>
    <div class="pm-field-row">
      <pm-input label="Expires" inputmode="numeric" autocomplete="cc-exp" mask="99/99" placeholder="MM/YY" required data-ref="card-exp"></pm-input>
      <pm-input label="Security code" inputmode="numeric" autocomplete="cc-csc" mask="9999" placeholder="123" required data-ref="card-code"></pm-input>
    </div>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-card">Cancel</pm-button>
  <pm-button slot="footer" type="submit" form="card-form">Save card</pm-button>
</pm-dialog>
<pm-dialog heading="Billing details" data-ref="details-dialog">
  <form class="pm-stack" method="post" novalidate id="details-form" data-ref="details-form">
    <pm-input name="email" label="Billing email" type="email" autocomplete="email" value="{{details.email}}" required hint="Invoices are sent here." data-ref="edit-email"></pm-input>
    <pm-input name="company" label="Company" autocomplete="organization" value="{{details.company}}" required data-ref="edit-company"></pm-input>
    <pm-input name="tax" label="Tax number" value="{{details.taxId}}" data-ref="edit-tax"></pm-input>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-details">Cancel</pm-button>
  <pm-button slot="footer" type="submit" form="details-form">Save</pm-button>
</pm-dialog>
<pm-dialog heading="Invoice" data-ref="invoice-dialog">
  <pm-description-list divided label="Invoice">
    <pm-description-item label="Number"><span data-ref="invoice-id"></span></pm-description-item>
    <pm-description-item label="Date"><span data-ref="invoice-date"></span></pm-description-item>
    <pm-description-item label="For"><span data-ref="invoice-period"></span></pm-description-item>
    <pm-description-item label="Status"><pm-badge data-ref="invoice-status"></pm-badge></pm-description-item>
    <pm-description-item label="Total"><strong class="pm-tabular" data-ref="invoice-amount"></strong></pm-description-item>
  </pm-description-list>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-invoice">Close</pm-button>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="pay" data-ref="pay" hidden>Pay now</pm-button>
  <pm-button slot="footer" icon-start="download" data-action="download">Download</pm-button>
</pm-dialog>`;

export const billing = definePattern({
  id: 'billing',
  title: 'Billing and invoices',
  category: 'Application',
  app: true,
  tags: ['billing', 'subscription', 'invoices', 'form', 'table'],
  description: 'A plan whose price follows the seats and billing period, usage, a checked card form, billing details, and invoices to open, pay and download.',
  source: shell('billing', page, { after: dialogs }),
  data,
  behavior: setup,
});
