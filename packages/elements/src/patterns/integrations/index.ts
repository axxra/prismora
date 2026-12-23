import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<header class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Integrations</h1>
    <p class="pm-text-sm pm-muted" role="status" data-ref="summary">{{summary}}</p>
  </div>
  <div class="pm-page-actions">
    <pm-button variant="outline" tone="neutral" icon-start="plus" href="/settings/api-keys">Build your own</pm-button>
  </div>
</header>
<pm-filter-bar label="Search integrations" placeholder="Search integrations" data-ref="filters">
  <pm-select label="Category" hide-label value="all" options="{{categories}}" data-ref="category"></pm-select>
  <pm-segmented label="Show" value="all" data-ref="show">
    <pm-segment value="all">All</pm-segment>
    <pm-segment value="connected">Connected</pm-segment>
    <pm-segment value="available">Available</pm-segment>
  </pm-segmented>
</pm-filter-bar>
<div class="pm-grid pm-items-stretch" data-fit data-ref="grid">
  <template each="integrations" as="app">
    <pm-card data-integration="{{app.id}}">
      <div class="pm-stack pm-gap-3">
        <div class="pm-cluster pm-items-start">
          <pm-avatar shape="square" name="{{app.name}}"></pm-avatar>
          <div class="pm-stack pm-gap-0 pm-grow">
            <h2 class="pm-text-md pm-weight-semibold">{{app.name}}</h2>
            <span class="pm-text-xs pm-muted">{{app.category}}</span>
          </div>
          <pm-badge tone="success" data-connected hidden="{{app.available}}">Connected</pm-badge>
        </div>
        <p class="pm-text-sm pm-muted">{{app.description}}</p>
        <p class="pm-text-xs pm-muted" data-account hidden="{{app.available}}">{{app.account}}</p>
      </div>
      <pm-button slot="footer" size="sm" icon-start="plug" data-action="connect" data-id="{{app.id}}" hidden="{{app.connected}}">Connect</pm-button>
      <pm-button slot="footer" size="sm" variant="outline" tone="neutral" icon-start="settings" data-action="configure" data-id="{{app.id}}" hidden="{{app.available}}">Configure</pm-button>
    </pm-card>
  </template>
</div>
<pm-empty-state bordered icon="search" heading="No integration matches" heading-level="2" description="Try another word or category, or build your own with the API." data-ref="none" hidden>
  <pm-button variant="outline" tone="neutral" data-action="clear">Show all integrations</pm-button>
</pm-empty-state>`;

const overlays = `<pm-dialog heading="Connect" data-ref="connect-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="connect-form">
    <p class="pm-text-sm pm-muted" data-ref="connect-text"></p>
    <pm-input name="account" label="Account or workspace" placeholder="your-team" required data-ref="connect-account"></pm-input>
    <pm-checkbox-group name="permissions" label="Lumen may" required data-ref="connect-permissions"></pm-checkbox-group>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-connect">Cancel</pm-button>
  <pm-button slot="footer" icon-start="plug" data-action="confirm-connect">Connect</pm-button>
</pm-dialog>
<pm-drawer heading="Settings" description="What this integration does for your workspace." data-ref="config">
  <div class="pm-stack pm-gap-5">
    <pm-description-list divided label="Connection">
      <pm-description-item label="Account"><span data-ref="config-account"></span></pm-description-item>
      <pm-description-item label="Category"><span data-ref="config-category"></span></pm-description-item>
    </pm-description-list>
    <pm-switch label="Send events" hint="Turn off to pause it without disconnecting." checked data-ref="config-enabled"></pm-switch>
    <pm-select label="Post to" options="{{channels}}" value="orders" data-ref="config-channel"></pm-select>
    <pm-checkbox-group label="Events" value="orders,tickets" data-ref="config-events">
      <pm-choice value="orders">New orders</pm-choice>
      <pm-choice value="tickets">Ticket replies</pm-choice>
      <pm-choice value="payouts">Payouts</pm-choice>
    </pm-checkbox-group>
  </div>
  <pm-button slot="footer" variant="ghost" tone="danger" data-action="disconnect">Disconnect</pm-button>
  <pm-button slot="footer" data-action="save-config">Save</pm-button>
</pm-drawer>`;

export const integrations = definePattern({
  id: 'integrations',
  title: 'Integrations',
  category: 'Application',
  app: true,
  tags: ['integrations', 'cards', 'filters', 'dialog', 'drawer'],
  description: 'Apps to connect, searched and filtered by category and status: connect one with its permissions, configure it in a drawer, or disconnect it.',
  source: shell('integrations', page, { after: overlays }),
  data,
  behavior: setup,
});
