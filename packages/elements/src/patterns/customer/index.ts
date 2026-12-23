import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<header class="pm-page-header">
  <div>
    <pm-breadcrumb label="Breadcrumb">
      <pm-breadcrumb-item href="/dashboard">Overview</pm-breadcrumb-item>
      <pm-breadcrumb-item href="/customer">Customers</pm-breadcrumb-item>
      <pm-breadcrumb-item current><span data-field="name">{{customer.name}}</span></pm-breadcrumb-item>
    </pm-breadcrumb>
    <div class="pm-cluster pm-gap-4">
      <pm-avatar size="lg" name="{{customer.name}}" status="online" data-ref="avatar"></pm-avatar>
      <div class="pm-stack pm-gap-1">
        <div class="pm-cluster">
          <h1 class="pm-page-title" data-field="name">{{customer.name}}</h1>
          <pm-badge tone="accent">{{customer.plan}}</pm-badge>
        </div>
        <p class="pm-text-sm pm-muted"><span data-field="role">{{customer.role}}</span> at <span data-field="company">{{customer.company}}</span> · {{customer.since}}</p>
      </div>
    </div>
  </div>
  <div class="pm-page-actions">
    <pm-button variant="outline" tone="neutral" icon-start="pencil" data-action="edit">Edit</pm-button>
    <pm-button icon-start="plus" data-action="new-order">New order</pm-button>
    <pm-button variant="ghost" tone="neutral" icon icon-start="more-horizontal" label="More actions" popovertarget="customer-menu" aria-haspopup="menu"></pm-button>
    <pm-menu id="customer-menu">
      <button role="menuitem" data-action="copy-link">Copy link to customer</button>
      <button role="menuitem" data-action="export">Export orders</button>
      <hr>
      <button role="menuitem" data-action="archive">Archive customer</button>
    </pm-menu>
  </div>
</header>
<pm-alert live tone="warning" heading="This customer is archived" data-ref="archived" hidden>
  New orders are blocked and the customer is hidden from lists.
  <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="restore">Restore</pm-button>
</pm-alert>
<div class="pm-bento pm-gap-4">
  <template each="stats" as="stat">
    <pm-card size="sm" data-span="3" data-stat="{{stat.id}}">
      <pm-stat label="{{stat.label}}" value="{{stat.value}}" icon="{{stat.icon}}" description="{{stat.note}}"></pm-stat>
    </pm-card>
  </template>
</div>
<pm-tabs label="Customer" data-ref="tabs">
  <pm-tab>Overview</pm-tab>
  <pm-tab count="{{orderCount}}" data-ref="orders-tab">Orders</pm-tab>
  <pm-tab count="{{noteCount}}" data-ref="notes-tab">Notes</pm-tab>
  <pm-tab>Activity</pm-tab>
  <pm-tab-panel>
    <div class="pm-bento pm-gap-4">
      <pm-card data-span="8" heading="Spend in {{year}}" description="Paid and shipped orders per month">
        <pm-chart type="bar" label="Spend per month" value-prefix="$" height="220" hide-legend labels="{{spendLabels}}" values="{{spend}}" data-ref="spend"></pm-chart>
      </pm-card>
      <pm-card data-span="4" heading="Contact">
        <pm-description-list divided layout="vertical" label="Contact details">
          <pm-description-item label="Email">
            <span class="pm-cluster pm-gap-1"><a href="mailto:{{customer.email}}" data-field="email">{{customer.email}}</a><pm-copy-button size="sm" value="{{customer.email}}" label="Copy email" data-ref="copy-email"></pm-copy-button></span>
          </pm-description-item>
          <pm-description-item label="Phone"><span data-field="phone">{{customer.phone}}</span></pm-description-item>
          <pm-description-item label="Location">{{customer.city}}</pm-description-item>
          <pm-description-item label="Account owner">
            <span class="pm-cluster"><pm-avatar size="xs" name="{{customer.owner}}"></pm-avatar>{{customer.owner}}</span>
          </pm-description-item>
        </pm-description-list>
      </pm-card>
      <pm-card data-span="8" heading="Recent orders">
        <pm-data-table label="Recent orders" row-key="id" stack="auto" columns="{{orderColumns}}" rows="{{recent}}" data-ref="recent"></pm-data-table>
        <pm-button slot="footer" variant="link" size="sm" icon-end="arrow-right" data-action="all-orders">All orders</pm-button>
      </pm-card>
      <pm-card data-span="4" heading="Tags" description="Used in segments and automations">
        <div class="pm-cluster" role="list" aria-label="Tags" data-ref="tags">
          <template each="tags" as="tag">
            <pm-tag removable role="listitem" value="{{tag}}">{{tag}}</pm-tag>
          </template>
        </div>
        <form class="pm-cluster pm-nowrap pm-items-start" method="post" data-ref="tag-form">
          <pm-input class="pm-grow" name="tag" label="New tag" hide-label placeholder="Add a tag" size="sm" maxlength="24"></pm-input>
          <pm-button type="submit" size="sm" variant="outline" tone="neutral">Add</pm-button>
        </form>
      </pm-card>
    </div>
  </pm-tab-panel>
  <pm-tab-panel>
    <section class="pm-section" aria-label="Orders">
      <pm-segmented label="Status" value="all" size="sm" data-ref="status">
        <template each="statuses" as="status">
          <pm-segment value="{{status.value}}">{{status.label}} <span class="pm-text-xs pm-muted pm-tabular">{{status.count}}</span></pm-segment>
        </template>
      </pm-segmented>
      <pm-data-table label="Orders" row-key="id" stack="auto" page-size="10" columns="{{orderColumns}}" rows="{{orders}}" empty-text="No orders with this status." data-ref="orders"></pm-data-table>
    </section>
  </pm-tab-panel>
  <pm-tab-panel>
    <div class="pm-stack pm-measure">
      <form class="pm-stack pm-gap-3" method="post" data-ref="note-form">
        <pm-textarea name="note" label="Add a note" placeholder="Visible to your team only" rows="3" maxlength="500" show-count required></pm-textarea>
        <div class="pm-cluster pm-justify-end">
          <pm-button type="submit" icon-start="plus">Add note</pm-button>
        </div>
      </form>
      <pm-timeline label="Notes" data-ref="notes">
        <template each="notes" as="note">
          <pm-timeline-item heading="{{note.author}}" time="{{note.when}}" icon="message-circle">{{note.text}}</pm-timeline-item>
        </template>
      </pm-timeline>
    </div>
  </pm-tab-panel>
  <pm-tab-panel>
    <pm-timeline class="pm-measure" label="Activity">
      <template each="activity" as="event">
        <pm-timeline-item heading="{{event.heading}}" time="{{event.time}}" tone="{{event.tone}}" icon="{{event.icon}}">{{event.text}}</pm-timeline-item>
      </template>
    </pm-timeline>
  </pm-tab-panel>
</pm-tabs>`;

const after = `<pm-dialog heading="Edit customer" description="Changes show everywhere this customer appears." data-ref="edit">
  <form class="pm-stack" method="post" data-ref="edit-form">
    <pm-input name="name" label="Full name" value="{{customer.name}}" required autocomplete="off"></pm-input>
    <div class="pm-field-row">
      <pm-input name="company" label="Company" value="{{customer.company}}"></pm-input>
      <pm-input name="role" label="Role" value="{{customer.role}}"></pm-input>
    </div>
    <pm-input name="email" type="email" label="Email" value="{{customer.email}}" required></pm-input>
    <pm-phone-input name="phone" label="Phone" value="+12125550142"></pm-phone-input>
    <div class="pm-cluster pm-justify-end">
      <pm-button type="button" variant="outline" tone="neutral" data-action="cancel-edit">Cancel</pm-button>
      <pm-button type="submit">Save changes</pm-button>
    </div>
  </form>
</pm-dialog>
<pm-dialog heading="New order" description="Create an order by hand, for a sale made by phone or in person." data-ref="new-order">
  <form class="pm-stack" method="post" data-ref="new-form">
    <div class="pm-field-row">
      <pm-number-input name="items" label="Items" value="1" min="1" max="99"></pm-number-input>
      <pm-number-input name="total" label="Total (USD)" value="120" min="1" step="1"></pm-number-input>
    </div>
    <div class="pm-cluster pm-justify-end">
      <pm-button type="button" variant="outline" tone="neutral" data-action="cancel-new">Cancel</pm-button>
      <pm-button type="submit">Create order</pm-button>
    </div>
  </form>
</pm-dialog>`;

export const customer = definePattern({
  id: 'customer',
  title: 'Customer 360',
  category: 'Application',
  app: true,
  tags: ['detail page', 'tabs', 'table', 'notes', 'form', 'chart'],
  description: 'Customer record with statistics worked out from the orders, tabs for overview, orders, notes and activity, editable details, tags and an archive flow.',
  source: shell('customers', page, { back: '/dashboard', after }),
  data,
  behavior: setup,
});
