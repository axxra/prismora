import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<header class="pm-page-header">
  <div>
    <pm-breadcrumb label="Breadcrumb">
      <pm-breadcrumb-item href="/settings">Settings</pm-breadcrumb-item>
      <pm-breadcrumb-item current>API keys</pm-breadcrumb-item>
    </pm-breadcrumb>
    <h1 class="pm-page-title">API keys</h1>
    <p class="pm-text-sm pm-muted">Keys let your servers and scripts use the Lumen API as this workspace.</p>
  </div>
  <div class="pm-page-actions">
    <pm-button variant="outline" tone="neutral" icon-start="book-open" href="{{docs}}">API docs</pm-button>
    <pm-button icon-start="plus" data-action="new">Create key</pm-button>
  </div>
</header>
<pm-alert live tone="success" icon="key" heading="Copy your new key now" data-ref="reveal" hidden>
  <div class="pm-stack pm-gap-3">
    <p>This is the only time the whole key is shown. Store it in a secret manager: if it is lost, revoke it and create another.</p>
    <pm-input label="New key" hide-label readonly data-ref="secret"></pm-input>
    <div class="pm-cluster">
      <pm-copy-button show-label label="Copy key" data-ref="copy"></pm-copy-button>
    </div>
  </div>
  <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="saved">I have stored it</pm-button>
</pm-alert>
<section class="pm-section" aria-label="Keys">
  <div class="pm-stack" data-state="ready" data-ref="region">
    <pm-data-table data-show="ready" label="API keys" row-key="id" row-clickable stack="auto" page-size="10" columns="{{columns}}" rows="{{keys}}" data-ref="table">
      <span slot="toolbar" class="pm-text-sm pm-muted" role="status" data-ref="summary">{{summary}}</span>
    </pm-data-table>
    <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Loading keys">
      <pm-skeleton shape="text" lines="2"></pm-skeleton>
      <pm-skeleton height="12rem"></pm-skeleton>
    </div>
    <pm-empty-state data-show="empty" bordered icon="key" heading="No API keys yet" heading-level="2" description="Create a key for each server or script, so one can be revoked without stopping the others.">
      <pm-button icon-start="plus" data-action="new">Create key</pm-button>
    </pm-empty-state>
  </div>
</section>
<pm-card heading="Using a key" description="Send it in the Authorization header of every request.">
  <pm-code-block label="Request with a key">curl https://api.lumen.example/v1/orders -H "Authorization: Bearer lm_live_…"</pm-code-block>
</pm-card>`;

const dialogs = `<pm-dialog heading="Create an API key" description="Give each key only the permissions it needs." data-ref="new-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="new-form">
    <pm-alert live tone="danger" heading="The key was not created" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
    <pm-input name="key" label="Name" placeholder="Production server" hint="Where the key is used, so you know which one to revoke." required data-ref="new-name"></pm-input>
    <pm-checkbox-group name="scopes" label="Permissions" value="read" required data-ref="new-scopes">
      <template each="scopes" as="scope">
        <pm-choice value="{{scope.value}}" description="{{scope.description}}">{{scope.label}}</pm-choice>
      </template>
    </pm-checkbox-group>
    <pm-select name="expiry" label="Expires after" value="90" options="{{expiries}}" data-ref="new-expiry"></pm-select>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-new">Cancel</pm-button>
  <pm-button slot="footer" data-action="create" data-ref="create">Create key</pm-button>
</pm-dialog>
<pm-dialog heading="API key" data-ref="key-dialog">
  <pm-description-list divided label="Key details">
    <pm-description-item label="Key"><code class="pm-text-sm" data-ref="key-prefix"></code></pm-description-item>
    <pm-description-item label="Permissions"><span data-ref="key-scopes"></span></pm-description-item>
    <pm-description-item label="Created"><span data-ref="key-created"></span></pm-description-item>
    <pm-description-item label="Last used"><span data-ref="key-used"></span></pm-description-item>
    <pm-description-item label="Expires"><span data-ref="key-expires"></span></pm-description-item>
    <pm-description-item label="Status"><pm-badge data-ref="key-status"></pm-badge></pm-description-item>
  </pm-description-list>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-key">Close</pm-button>
  <pm-button slot="footer" tone="danger" icon-start="trash" data-action="revoke">Revoke key</pm-button>
</pm-dialog>`;

export const apiKeys = definePattern({
  id: 'api-keys',
  title: 'API keys',
  category: 'Application',
  app: true,
  tags: ['settings', 'security', 'table', 'dialog', 'form'],
  description: 'API keys with their permissions and use: create a key, see and copy it once, open one for its details, and revoke it after a confirmation.',
  states: ['loading', 'empty'],
  source: shell('api-keys', page, { back: '/settings', after: dialogs }),
  data,
  behavior: setup,
});
