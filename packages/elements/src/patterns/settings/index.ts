import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Settings</h1>
    <p class="pm-text-sm pm-muted">Your profile, preferences, notifications and security.</p>
  </div>
</div>
<pm-tabs label="Settings" orientation="vertical" data-ref="tabs">
  <pm-tab>Profile</pm-tab>
  <pm-tab>Preferences</pm-tab>
  <pm-tab>Notifications</pm-tab>
  <pm-tab>Security</pm-tab>
  <pm-tab>Danger zone</pm-tab>

  <pm-tab-panel>
    <pm-card class="pm-measure" heading="Profile" description="How you appear to the people you work with.">
      <form class="pm-stack" method="post" novalidate data-ref="profile-form">
        <div class="pm-cluster pm-gap-4">
          <pm-avatar name="{{profile.name}}" size="lg" data-ref="avatar"></pm-avatar>
          <span class="pm-stack pm-gap-0 pm-grow">
            <strong data-ref="shown-name">{{profile.name}}</strong>
            <span class="pm-text-sm pm-muted" data-ref="shown-address">lumen.example/{{profile.username}}</span>
          </span>
        </div>
        <div class="pm-field-row">
          <pm-input label="Display name" name="name" value="{{profile.name}}" autocomplete="name" required data-field="name"></pm-input>
          <pm-input label="Username" name="username" value="{{profile.username}}" icon-start="at-sign" autocomplete="nickname" required hint="Small letters, digits and hyphens." data-field="username"></pm-input>
        </div>
        <pm-input label="Email" type="email" name="email" value="{{profile.email}}" icon-start="mail" autocomplete="email" required data-field="email"></pm-input>
        <pm-textarea label="About you" name="bio" rows="3" maxlength="160" show-count value="{{profile.bio}}" data-field="bio"></pm-textarea>
        <pm-alert live tone="danger" heading="Your changes were not saved" data-ref="profile-failed" hidden>They are still here. Check your connection and try again.</pm-alert>
        <div class="pm-cluster">
          <pm-button type="submit" disabled data-ref="save">Save changes</pm-button>
          <pm-button variant="ghost" tone="neutral" disabled data-action="discard" data-ref="discard">Discard</pm-button>
          <span class="pm-text-sm pm-muted" role="status" data-ref="profile-status">No changes</span>
        </div>
      </form>
    </pm-card>
  </pm-tab-panel>

  <pm-tab-panel>
    <pm-card class="pm-measure" heading="Preferences" description="Saved as you change them.">
      <div class="pm-stack">
        <div class="pm-field-row">
          <pm-select label="Language" options="{{languages}}" value="{{profile.language}}" data-pref="language"></pm-select>
          <pm-select label="Time zone" options="{{zones}}" value="{{profile.zone}}" data-pref="zone"></pm-select>
        </div>
        <pm-segmented label="Clock" value="{{profile.hour}}" data-pref="hour">
          <template each="hours" as="hour">
            <pm-segment value="{{hour.value}}">{{hour.label}}</pm-segment>
          </template>
        </pm-segmented>
        <pm-alert tone="info" icon="calendar" heading="Dates and times will look like this"><span data-ref="preview">{{preview}}</span></pm-alert>
      </div>
    </pm-card>
  </pm-tab-panel>

  <pm-tab-panel>
    <pm-card class="pm-measure" heading="Notifications" description="Choose what reaches you, and where.">
      <div class="pm-stack">
        <pm-switch label="Pause all notifications" hint="Nothing is sent until you turn this off." data-ref="pause"></pm-switch>
        <pm-list divided bordered label="Notifications" data-ref="events">
          <template each="events" as="event">
            <pm-list-item heading="{{event.label}}" description="{{event.hint}}">
              <span slot="end" class="pm-cluster pm-gap-4">
                <pm-switch size="sm" label="Email" checked="{{event.email}}" data-event="{{event.id}}" data-channel="email"></pm-switch>
                <pm-switch size="sm" label="Phone" checked="{{event.push}}" data-event="{{event.id}}" data-channel="push"></pm-switch>
              </span>
            </pm-list-item>
          </template>
        </pm-list>
        <p class="pm-text-sm pm-muted" role="status" data-ref="events-status">Changes are saved at once.</p>
      </div>
    </pm-card>
  </pm-tab-panel>

  <pm-tab-panel>
    <div class="pm-stack pm-measure">
      <pm-card heading="Password" description="Use at least 12 characters. A sentence is easiest to remember.">
        <form class="pm-stack" method="post" novalidate data-ref="password-form">
          <input type="email" name="email" autocomplete="username" value="{{profile.email}}" readonly hidden data-ref="account">
          <pm-input name="current" label="Current password" type="password" autocomplete="current-password" password-toggle required data-ref="current"></pm-input>
          <div class="pm-field-row">
            <pm-input name="new" label="New password" type="password" autocomplete="new-password" password-toggle strength required data-ref="new"></pm-input>
            <pm-input name="repeat" label="Repeat the new password" type="password" autocomplete="new-password" password-toggle required data-ref="repeat"></pm-input>
          </div>
          <pm-alert live tone="danger" heading="The password was not changed" data-ref="password-failed" hidden>Check your connection and try again.</pm-alert>
          <div class="pm-cluster">
            <pm-button type="submit" data-ref="change">Change password</pm-button>
            <span class="pm-text-sm pm-muted" role="status" data-ref="password-status">Changed 3 months ago</span>
          </div>
        </form>
      </pm-card>
      <pm-card heading="Two-step verification" description="A code from your authenticator app, after your password.">
        <div class="pm-stack">
          <pm-alert tone="success" icon="shield-check" heading="Two-step verification is on" data-ref="two-step-note">Your account asks for a code on every new device.</pm-alert>
          <pm-switch label="Ask for a code when I sign in" checked data-ref="two-step"></pm-switch>
        </div>
      </pm-card>
      <pm-card heading="Passkeys" description="Sign in with your fingerprint, face or screen lock.">
        <div class="pm-stack">
          <pm-list divided bordered label="Passkeys" data-ref="passkeys">
            <template each="passkeys" as="key">
              <pm-list-item icon-start="fingerprint" heading="{{key.name}}" description="{{key.added}}" data-id="{{key.id}}">
                <pm-button slot="end" size="sm" variant="ghost" tone="neutral" data-action="remove-passkey">Remove</pm-button>
              </pm-list-item>
            </template>
          </pm-list>
          <div><pm-button variant="outline" tone="neutral" icon-start="plus" data-action="add-passkey">Add a passkey for this device</pm-button></div>
        </div>
      </pm-card>
      <pm-card heading="Where you are signed in">
        <div class="pm-stack">
          <pm-list divided bordered label="Sessions" data-ref="sessions">
            <template each="sessions" as="session">
              <pm-list-item icon-start="{{session.icon}}" heading="{{session.device}}" data-id="{{session.id}}">
                <span class="pm-text-sm pm-muted">{{session.place}} · {{session.seen}}</span>
                <span slot="end" class="pm-cluster">
                  <template if="session.current">
                    <pm-badge tone="success">This device</pm-badge>
                  </template>
                  <pm-button size="sm" variant="ghost" tone="neutral" data-action="sign-out" hidden="{{session.current}}">Sign out</pm-button>
                </span>
              </pm-list-item>
            </template>
          </pm-list>
          <div><pm-button variant="outline" tone="danger" icon-start="log-out" data-action="sign-out-others" data-ref="sign-out-others">Sign out everywhere else</pm-button></div>
        </div>
      </pm-card>
    </div>
  </pm-tab-panel>

  <pm-tab-panel>
    <div class="pm-stack pm-measure">
      <pm-card heading="Your data" description="A file with your profile, preferences and notification choices.">
        <div><pm-button variant="outline" tone="neutral" icon-start="download" data-action="export">Download my data</pm-button></div>
      </pm-card>
      <pm-card tone="danger" heading="Delete this workspace" description="Projects, files and members are removed after 30 days. Until then you can change your mind.">
        <div class="pm-stack">
          <pm-alert live tone="warning" heading="This workspace is set to be deleted" data-ref="deleting" hidden>
            It is removed in 30 days.
            <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="keep">Keep the workspace</pm-button>
          </pm-alert>
          <div><pm-button tone="danger" variant="outline" icon-start="trash" data-action="delete" data-ref="delete">Delete workspace</pm-button></div>
        </div>
      </pm-card>
    </div>
  </pm-tab-panel>
</pm-tabs>`;

const dialogs = `<pm-dialog heading="Delete the workspace?" description="Type the name of the workspace to confirm." tone="danger" data-ref="delete-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="delete-form">
    <pm-input name="workspace" label="Workspace name" placeholder="{{workspace}}" autocomplete="off" data-ref="delete-name"></pm-input>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-delete">Cancel</pm-button>
  <pm-button slot="footer" tone="danger" disabled data-action="confirm-delete" data-ref="confirm-delete">Delete workspace</pm-button>
</pm-dialog>`;

export const settings = definePattern({
  id: 'settings',
  title: 'Account settings',
  category: 'Application',
  app: true,
  tags: ['settings', 'form', 'validation', 'notifications', 'security'],
  description: 'A checked profile form with unsaved changes, preferences with a live date preview, a notification matrix, password, passkeys, sessions and a guarded delete.',
  source: shell('settings', page, { after: dialogs }),
  data,
  behavior: setup,
});
