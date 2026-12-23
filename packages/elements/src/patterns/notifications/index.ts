import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <div class="pm-cluster">
        <h1 class="pm-page-title">Notifications</h1>
        <pm-badge data-show="ready" tone="accent" data-ref="unread">{{unreadText}}</pm-badge>
      </div>
      <p class="pm-text-sm pm-muted">Mentions, payments and security events from your workspace.</p>
    </div>
    <div class="pm-page-actions">
      <pm-button data-show="ready" variant="outline" tone="neutral" icon-start="check-check" data-action="read-all" data-ref="read-all">Mark all read</pm-button>
      <pm-button variant="ghost" tone="neutral" icon-start="settings" href="/settings">Settings</pm-button>
    </div>
  </header>
  <pm-alert live tone="info" icon="bell-off" heading="Notifications are paused" data-ref="paused" hidden>
    Nothing new is shown or sent until you turn them back on.
    <pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="resume">Turn on</pm-button>
  </pm-alert>
  <div class="pm-split" data-side="end" style="--pm-side: 19rem">
    <div class="pm-stack">
      <div class="pm-filter-bar">
        <pm-segmented label="Show" value="all" size="sm" data-ref="filter">
          <pm-segment value="all">All</pm-segment>
          <pm-segment value="unread">Unread</pm-segment>
          <pm-segment value="read">Read</pm-segment>
        </pm-segmented>
      </div>
      <div class="pm-stack" data-show="loading" aria-hidden="true">
        <pm-skeleton lines="2"></pm-skeleton>
        <pm-skeleton lines="2"></pm-skeleton>
        <pm-skeleton lines="2"></pm-skeleton>
        <pm-skeleton lines="2"></pm-skeleton>
      </div>
      <pm-empty-state data-show="empty" icon="bell" heading="No notifications yet" description="Mentions, payments and security events appear here." bordered></pm-empty-state>
      <div class="pm-stack" data-show="ready" data-ref="groups">
        <template each="groups" as="group">
          <section class="pm-stack pm-gap-2" data-day="{{group.day}}">
            <h2 class="pm-eyebrow">{{group.day}}</h2>
            <pm-list label="{{group.day}}" divided bordered>
              <template each="group.items" as="item">
                <pm-list-item heading="{{item.title}}" data-id="{{item.id}}" data-kind="{{item.kind}}">
                  <pm-indicator slot="start" dot="{{item.unread}}" label="Unread" tone="accent"><span class="pm-feature-icon" data-tone="{{item.tone}}"><pm-icon name="{{item.icon}}"></pm-icon></span></pm-indicator>
                  <span class="pm-text-sm pm-muted">{{item.text}} <span class="pm-tabular pm-nowrap">· {{item.time}}</span></span>
                  <div slot="end" class="pm-cluster pm-gap-1">
                    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="mail-open" label="Mark as read or unread" data-action="toggle"></pm-button>
                    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="x" label="Dismiss" data-action="dismiss"></pm-button>
                  </div>
                </pm-list-item>
              </template>
            </pm-list>
          </section>
        </template>
        <pm-empty-state icon="check-check" heading="You are all caught up" description="Nothing matches this filter." bordered data-ref="none" hidden>
          <pm-button variant="outline" tone="neutral" data-action="show-all">Show everything</pm-button>
        </pm-empty-state>
      </div>
    </div>
    <aside class="pm-stack pm-sticky-side" aria-label="Notification options">
      <pm-card heading="Topics">
        <pm-checkbox-group label="Topics to show" hide-label value="{{shown}}" data-ref="topics">
          <template each="topics" as="topic">
            <pm-choice value="{{topic.value}}">{{topic.label}}</pm-choice>
          </template>
        </pm-checkbox-group>
      </pm-card>
      <pm-card>
        <pm-switch label="Pause notifications" hint="Nothing new is shown or sent." data-ref="pause"></pm-switch>
      </pm-card>
    </aside>
  </div>
</div>`;

export const notifications = definePattern({
  id: 'notifications',
  title: 'Notifications',
  category: 'Application',
  app: true,
  tags: ['notifications', 'list', 'filters', 'undo', 'states'],
  description: 'A notification centre grouped by day: filter by read state and topic, mark read or unread, dismiss with undo, mark all read, pause.',
  states: ['loading', 'empty'],
  source: shell('notifications', page),
  data,
  behavior: setup,
});
