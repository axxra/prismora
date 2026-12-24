import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Team</h1>
    <p class="pm-text-sm pm-muted" data-ref="seats">{{seatsText}}</p>
  </div>
  <pm-button icon-start="user-plus" data-action="invite">Invite people</pm-button>
</div>
<div class="pm-grid" data-min="sm" data-fit>
  <template each="counts" as="count">
    <pm-card size="sm" data-count="{{count.id}}">
      <pm-stat label="{{count.label}}" value="{{count.value}}" icon="{{count.icon}}"></pm-stat>
    </pm-card>
  </template>
</div>
<pm-tabs label="Team" data-ref="tabs">
  <pm-tab>Members</pm-tab>
  <pm-tab count="{{inviteCount}}" count-label="{count} open" data-ref="invites-tab">Invitations</pm-tab>
  <pm-tab>Roles</pm-tab>

  <pm-tab-panel>
    <div class="pm-stack">
      <div class="pm-filter-bar">
        <pm-input type="search" label="Search people" hide-label placeholder="Search by name, email or team…" icon-start="search" size="sm" data-ref="search"></pm-input>
        <pm-select label="Role" hide-label size="sm" options="{{roleFilter}}" value="all" data-ref="role-filter"></pm-select>
      </div>
      <pm-data-table label="Members" row-key="id" row-clickable stack="auto" page-size="10" columns="{{columns}}" rows="{{members}}" empty-text="Nobody matches this search." data-ref="table"></pm-data-table>
    </div>
  </pm-tab-panel>

  <pm-tab-panel>
    <div class="pm-stack">
      <pm-list divided bordered label="Open invitations" data-ref="invites">
        <template each="invitations" as="invite">
          <pm-list-item icon-start="mail" heading="{{invite.email}}" description="{{invite.sent}} as {{invite.role}}" data-id="{{invite.id}}">
            <pm-button slot="end" size="sm" variant="ghost" tone="neutral" data-action="resend">Send again</pm-button>
            <pm-button slot="end" size="sm" variant="ghost" tone="danger" data-action="revoke">Withdraw</pm-button>
          </pm-list-item>
        </template>
      </pm-list>
      <pm-empty-state icon="mail" heading="No open invitations" description="People you invite appear here until they join." bordered data-ref="no-invites" hidden>
        <pm-button data-action="invite">Invite people</pm-button>
      </pm-empty-state>
    </div>
  </pm-tab-panel>

  <pm-tab-panel>
    <div class="pm-stack">
      <p class="pm-muted">What each role may do. The owner is changed in Billing.</p>
      <pm-table label="What each role may do" stack="auto" striped columns="{{permissionColumns}}" rows="{{permissions}}"></pm-table>
    </div>
  </pm-tab-panel>
</pm-tabs>`;

const dialogs = `<pm-dialog heading="Invite people" description="They get an email with a link to join." data-ref="invite-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="invite-form">
    <pm-textarea name="emails" label="Email addresses" rows="3" placeholder="name@company.com" hint="One per line, or with commas between them." required data-ref="emails"></pm-textarea>
    <pm-radio-group name="role" label="Role" value="Editor" variant="card" data-ref="invite-role">
      <template each="roles" as="role">
        <pm-radio value="{{role.value}}" description="{{role.description}}">{{role.label}}</pm-radio>
      </template>
    </pm-radio-group>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-invite">Cancel</pm-button>
  <pm-button slot="footer" icon-start="send" data-action="send-invite">Send invitations</pm-button>
</pm-dialog>
<pm-dialog heading="Member" data-ref="member-dialog">
  <div class="pm-stack">
    <div class="pm-cluster pm-gap-4">
      <pm-avatar name="Member" size="lg" data-ref="member-avatar"></pm-avatar>
      <span class="pm-stack pm-gap-0 pm-grow"><strong data-ref="member-name"></strong><span class="pm-text-sm pm-muted" data-ref="member-email"></span></span>
    </div>
    <pm-select label="Role" options="{{roles}}" data-ref="member-role"></pm-select>
    <pm-switch label="Suspended" hint="A suspended member keeps the seat but cannot sign in." data-ref="member-suspended"></pm-switch>
  </div>
  <pm-button slot="footer" variant="ghost" tone="danger" icon-start="trash" data-action="remove-member" data-ref="remove-member">Remove</pm-button>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-member">Cancel</pm-button>
  <pm-button slot="footer" data-action="save-member" data-ref="save-member">Save</pm-button>
</pm-dialog>`;

export const team = definePattern({
  id: 'team',
  title: 'Team and roles',
  category: 'Application',
  app: true,
  tags: ['team', 'roles', 'table', 'invite', 'permissions'],
  description: 'Members in a searchable table, roles changed in a dialog, invitations checked against the seats left, and a table of what each role may do.',
  source: shell('team', page, { after: dialogs }),
  data,
  behavior: setup,
});
