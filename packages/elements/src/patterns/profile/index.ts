import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<pm-card surface="gradient">
  <div class="pm-cluster pm-gap-4">
    <pm-avatar name="{{person.name}}" size="xl" status="{{person.status}}" data-ref="avatar"></pm-avatar>
    <div class="pm-stack pm-gap-1 pm-grow">
      <div class="pm-cluster">
        <h1 class="pm-page-title" data-field="name">{{person.name}}</h1>
        <pm-tag size="sm" tone="success" data-ref="status-tag">{{statusLabel}}</pm-tag>
      </div>
      <p class="pm-muted"><span data-field="role">{{person.role}}</span> · {{person.team}} · <span data-field="location">{{person.location}}</span></p>
      <p class="pm-text-sm pm-muted" data-ref="followers">{{followersText}}</p>
    </div>
    <div class="pm-page-actions">
      <pm-toggle data-ref="follow">Follow</pm-toggle>
      <pm-button variant="outline" tone="neutral" icon-start="message-circle" data-action="message">Message</pm-button>
      <pm-button icon-start="edit" data-action="edit">Edit profile</pm-button>
    </div>
  </div>
</pm-card>
<div class="pm-grid" data-fit style="--pm-grid-min: 9rem">
  <template each="stats" as="stat">
    <pm-stat label="{{stat.label}}" value="{{stat.value}}" icon="{{stat.icon}}"></pm-stat>
  </template>
</div>
<div class="pm-split" data-side="end" style="--pm-side: 20rem">
  <pm-tabs label="Profile sections" data-ref="tabs">
    <pm-tab>Activity</pm-tab>
    <pm-tab count="{{projectCount}}">Projects</pm-tab>
    <pm-tab>Team</pm-tab>
    <pm-tab-panel>
      <div class="pm-stack">
        <pm-segmented label="Show activity" value="all" size="sm" data-ref="kind">
          <pm-segment value="all">All</pm-segment>
          <pm-segment value="merge">Merged</pm-segment>
          <pm-segment value="comment">Comments</pm-segment>
          <pm-segment value="review">Reviews</pm-segment>
        </pm-segmented>
        <pm-timeline label="Activity" data-ref="activity">
          <template each="activity" as="item">
            <pm-timeline-item heading="{{item.heading}}" time="{{item.time}}" tone="{{item.tone}}" icon="{{item.icon}}" data-kind="{{item.kind}}" hidden="{{item.older}}">{{item.text}}</pm-timeline-item>
          </template>
        </pm-timeline>
        <div><pm-button variant="outline" tone="neutral" size="sm" data-action="older" data-ref="older">Show older activity</pm-button></div>
      </div>
    </pm-tab-panel>
    <pm-tab-panel>
      <pm-list divided label="Projects">
        <template each="projects" as="project">
          <pm-list-item icon-start="folder" heading="{{project.name}}" description="{{project.text}}">
            <pm-progress label="Progress of {{project.name}}" hide-label value="{{project.progress}}" max="100" size="sm"></pm-progress>
            <pm-badge slot="end" tone="{{project.tone}}">{{project.status}}</pm-badge>
          </pm-list-item>
        </template>
      </pm-list>
    </pm-tab-panel>
    <pm-tab-panel>
      <pm-list divided label="Team">
        <template each="team" as="member">
          <pm-list-item heading="{{member.name}}" description="{{member.role}}">
            <pm-avatar slot="start" name="{{member.name}}" size="sm" status="{{member.status}}"></pm-avatar>
            <pm-button slot="end" variant="ghost" tone="neutral" size="sm" icon icon-start="message-circle" label="Message {{member.name}}" data-action="message" data-to="{{member.name}}"></pm-button>
          </pm-list-item>
        </template>
      </pm-list>
    </pm-tab-panel>
  </pm-tabs>
  <aside class="pm-stack" aria-label="About">
    <pm-card heading="About">
      <div class="pm-stack">
        <p class="pm-text-sm" data-field="bio">{{person.bio}}</p>
        <pm-select label="Status" options="{{statuses}}" value="{{person.status}}" size="sm" data-ref="status"></pm-select>
        <pm-list divided label="Contact">
          <pm-list-item icon-start="mail" heading="{{person.email}}" description="Email"><pm-copy-button slot="end" value="{{person.email}}" label="Copy the email address" size="sm"></pm-copy-button></pm-list-item>
          <pm-list-item icon-start="phone" heading="{{person.phone}}" description="Phone"></pm-list-item>
          <pm-list-item icon-start="clock" heading="{{person.zone}}" description="Time zone"></pm-list-item>
        </pm-list>
      </div>
    </pm-card>
    <pm-card heading="Skills">
      <div class="pm-cluster pm-gap-2">
        <template each="skills" as="skill">
          <pm-tag size="sm">{{skill.label}}</pm-tag>
        </template>
      </div>
    </pm-card>
  </aside>
</div>`;

const dialogs = `<pm-dialog heading="Edit profile" data-ref="edit-dialog">
  <form class="pm-stack" method="post" novalidate id="edit-form" data-ref="edit-form">
    <pm-input name="name" label="Name" autocomplete="name" required data-ref="edit-name"></pm-input>
    <pm-input name="role" label="Role" required data-ref="edit-role"></pm-input>
    <pm-input name="location" label="Location" data-ref="edit-location"></pm-input>
    <pm-textarea name="bio" label="About" rows="4" maxlength="240" show-count data-ref="edit-bio"></pm-textarea>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-edit">Cancel</pm-button>
  <pm-button slot="footer" type="submit" form="edit-form">Save</pm-button>
</pm-dialog>
<pm-dialog heading="New message" data-ref="message-dialog">
  <form class="pm-stack" method="post" novalidate data-ref="message-form">
    <p class="pm-muted">To <strong data-ref="message-to"></strong></p>
    <pm-textarea name="message" label="Message" rows="4" maxlength="500" show-count required data-ref="message-text"></pm-textarea>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-message">Cancel</pm-button>
  <pm-button slot="footer" icon-start="send" data-action="send">Send</pm-button>
</pm-dialog>`;

export const profile = definePattern({
  id: 'profile',
  title: 'User profile',
  category: 'Application',
  app: true,
  tags: ['profile', 'tabs', 'timeline', 'dialog', 'form'],
  description: 'A person’s page: follow and message, a status that changes the avatar, an edit dialog that updates the page, and activity to filter and load.',
  source: shell('profile', page, { after: dialogs }),
  data,
  behavior: setup,
});
