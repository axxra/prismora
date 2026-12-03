import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<h1 class="pm-visually-hidden">Chat</h1>
<div class="pm-master-detail" data-ref="panes" style="--pm-master: 20rem">
  <pm-card size="sm">
    <div class="pm-stack pm-gap-3">
      <pm-input type="search" label="Search conversations" hide-label placeholder="Search people and groups" icon-start="search" size="sm" data-ref="search"></pm-input>
      <pm-list label="Conversations" data-ref="list">
        <template each="conversations" as="c">
          <pm-list-item heading="{{c.name}}" description="{{c.last}}" value="{{c.id}}" interactive data-id="{{c.id}}">
            <pm-indicator slot="start" count="{{c.unread}}" label="{count} unread"><pm-avatar name="{{c.name}}" size="sm" status="{{c.status}}"></pm-avatar></pm-indicator>
            <span slot="end" class="pm-text-xs pm-muted pm-nowrap" data-time>{{c.time}}</span>
          </pm-list-item>
        </template>
      </pm-list>
      <pm-empty-state icon="search" heading="No conversation found" description="Try a name or a word from a message." data-ref="none" hidden></pm-empty-state>
    </div>
  </pm-card>
  <pm-card size="sm">
    <div class="pm-pane">
      <div class="pm-cluster">
        <pm-button class="pm-detail-back" variant="ghost" tone="neutral" size="sm" icon icon-start="arrow-left" label="Back to the conversations" data-action="back"></pm-button>
        <pm-avatar name="{{name}}" size="sm" status="{{status}}" data-ref="who"></pm-avatar>
        <div class="pm-stack pm-gap-0 pm-grow"><strong data-ref="name">{{name}}</strong><span class="pm-text-xs pm-muted" data-ref="about">{{about}}</span></div>
        <pm-toggle size="sm" label="Mute this conversation" data-ref="mute"><pm-icon name="bell-off"></pm-icon></pm-toggle>
      </div>
      <pm-chat class="pm-pane-body" label="Messages" data-ref="thread">
        <template each="thread" as="m">
          <pm-chat-message from="{{m.from}}" name="{{m.name}}" time="{{m.time}}" status="{{m.status}}">{{m.text}}</pm-chat-message>
        </template>
      </pm-chat>
      <pm-composer label="Message" placeholder="Write a message" maxlength="1000" data-ref="composer"></pm-composer>
    </div>
  </pm-card>
</div>`;

export const chat = definePattern({
  id: 'chat',
  title: 'Team chat',
  category: 'Application',
  app: true,
  tags: ['chat', 'messages', 'master-detail', 'search'],
  description: 'Conversations beside a thread: search, unread counts, messages you send with their delivery status, replies that arrive, mute.',
  source: shell('chat', page, { search: 'Search messages…' }),
  data,
  behavior: setup,
});
