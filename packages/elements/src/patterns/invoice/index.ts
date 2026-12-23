import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<header class="pm-page-header">
  <div>
    <pm-breadcrumb label="Breadcrumb" data-print="hide">
      <pm-breadcrumb-item href="/dashboard">Overview</pm-breadcrumb-item>
      <pm-breadcrumb-item href="/orders">Orders</pm-breadcrumb-item>
      <pm-breadcrumb-item current>{{invoice.number}}</pm-breadcrumb-item>
    </pm-breadcrumb>
    <div class="pm-cluster">
      <h1 class="pm-page-title">Invoice {{invoice.number}}</h1>
      <pm-badge tone="warning" data-ref="status">{{invoice.status}}</pm-badge>
    </div>
  </div>
  <div class="pm-page-actions" data-print="hide">
    <pm-button variant="outline" tone="neutral" icon-start="download" data-action="download">Download</pm-button>
    <pm-button variant="outline" tone="neutral" icon-start="send" data-action="send">Send</pm-button>
    <pm-button variant="outline" tone="neutral" icon-start="check" data-action="paid" data-ref="mark-paid">Mark as paid</pm-button>
    <pm-button icon-start="printer" data-action="print">Print</pm-button>
  </div>
</header>
<pm-alert live tone="success" icon="check" heading="Paid" data-ref="paid" data-print="hide" hidden>Payment recorded. The amount due is now zero.</pm-alert>
<pm-card>
  <div class="pm-stack pm-gap-6">
    <div class="pm-cluster pm-justify-between">
      <span class="pm-brand"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></span>
      <span class="pm-text-2xl pm-heading">Invoice</span>
    </div>
    <div class="pm-grid" data-min="sm">
      <section class="pm-stack pm-gap-1" aria-label="From">
        <h2 class="pm-text-xs pm-muted pm-weight-semibold">From</h2>
        <strong>{{from.name}}</strong>
        <p class="pm-stack pm-gap-0 pm-text-sm">
          <template each="from.lines" as="line">
            <span>{{line}}</span>
          </template>
          <span>{{from.email}}</span>
          <span>Tax number {{from.taxId}}</span>
        </p>
      </section>
      <section class="pm-stack pm-gap-1" aria-label="Bill to">
        <h2 class="pm-text-xs pm-muted pm-weight-semibold">Bill to</h2>
        <strong>{{to.name}}</strong>
        <p class="pm-stack pm-gap-0 pm-text-sm">
          <template each="to.lines" as="line">
            <span>{{line}}</span>
          </template>
          <span>{{to.email}}</span>
          <span>Tax number {{to.taxId}}</span>
        </p>
      </section>
      <section class="pm-stack pm-gap-1" aria-label="Details">
        <h2 class="pm-text-xs pm-muted pm-weight-semibold">Details</h2>
        <dl class="pm-stack pm-gap-1 pm-text-sm">
          <div class="pm-cluster pm-justify-between"><dt class="pm-muted">Number</dt><dd class="pm-tabular">{{invoice.number}}</dd></div>
          <div class="pm-cluster pm-justify-between"><dt class="pm-muted">Issued</dt><dd>{{invoice.issued}}</dd></div>
          <div class="pm-cluster pm-justify-between"><dt class="pm-muted">Due</dt><dd>{{invoice.due}}</dd></div>
          <div class="pm-cluster pm-justify-between"><dt class="pm-muted">Terms</dt><dd>{{invoice.terms}}</dd></div>
          <div class="pm-cluster pm-justify-between"><dt class="pm-muted">Order</dt><dd>{{invoice.order}}</dd></div>
        </dl>
      </section>
    </div>
    <pm-table label="Invoice lines" stack="auto" columns="{{columns}}" rows="{{lines}}"></pm-table>
    <div class="pm-split" data-side="end">
      <div class="pm-stack pm-gap-2 pm-text-sm">
        <h2 class="pm-text-xs pm-muted pm-weight-semibold">How to pay</h2>
        <p>Bank transfer to {{bank.name}}. Reference: <strong>{{invoice.number}}</strong></p>
        <p class="pm-cluster pm-gap-1"><span>IBAN <span class="pm-font-mono">{{bank.iban}}</span></span><pm-copy-button size="sm" value="{{bank.iban}}" label="Copy IBAN" data-print="hide"></pm-copy-button></p>
        <p>BIC <span class="pm-font-mono">{{bank.bic}}</span></p>
        <p class="pm-muted">{{note}}</p>
      </div>
      <div class="pm-stack pm-gap-2">
        <dl class="pm-stack pm-gap-2 pm-text-sm" aria-label="Totals">
          <template each="totals" as="line">
            <div class="pm-cluster pm-justify-between"><dt class="pm-muted">{{line.label}}</dt><dd class="pm-tabular">{{line.value}}</dd></div>
          </template>
          <div class="pm-cluster pm-justify-between"><dt class="pm-muted">Total</dt><dd class="pm-tabular">{{total}}</dd></div>
        </dl>
        <hr class="pm-divider">
        <dl aria-label="Amount to pay">
          <div class="pm-cluster pm-justify-between pm-text-lg"><dt class="pm-weight-semibold">Amount due</dt><dd class="pm-tabular pm-weight-semibold" data-ref="due">{{total}}</dd></div>
        </dl>
      </div>
    </div>
  </div>
</pm-card>`;

const after = `<pm-dialog heading="Send invoice" description="The invoice goes as a PDF attachment, with a link to pay online." data-ref="send-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="send-form">
    <pm-input name="to" type="email" label="To" value="{{to.email}}" required data-ref="send-to"></pm-input>
    <pm-textarea name="message" label="Message" rows="3" value="Hello, please find invoice {{invoice.number}} attached. Thank you!" data-ref="send-message"></pm-textarea>
    <pm-checkbox name="copy" label="Send me a copy" data-ref="send-copy"></pm-checkbox>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-send">Cancel</pm-button>
  <pm-button slot="footer" icon-start="send" data-action="save-send">Send invoice</pm-button>
</pm-dialog>`;

export const invoice = definePattern({
  id: 'invoice',
  title: 'Printable invoice',
  category: 'Application',
  app: true,
  tags: ['invoice', 'print', 'table', 'billing', 'form'],
  description: 'An invoice that prints as a clean sheet in light colours without the app around it, with lines and tax, payment details, download, send and mark as paid.',
  source: shell('orders', page, { back: '/orders', after }),
  data,
  behavior: setup,
});
