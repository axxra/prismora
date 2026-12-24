import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Inbox</h1>
    <p class="pm-text-sm pm-muted" data-ref="unread">{{unread}}</p>
  </div>
  <div class="pm-cluster">
    <pm-button variant="outline" tone="neutral" icon-start="refresh" data-action="refresh" data-ref="refresh">Check mail</pm-button>
    <pm-button icon-start="edit" data-action="compose">Compose</pm-button>
  </div>
</div>
<div class="pm-filter-bar">
  <pm-segmented label="Folder" value="inbox" size="sm" data-ref="folder">
    <template each="folders" as="folder">
      <pm-segment value="{{folder.id}}">{{folder.label}}</pm-segment>
    </template>
  </pm-segmented>
  <pm-input type="search" label="Search mail" hide-label placeholder="Search mail…" icon-start="search" size="sm" data-ref="search"></pm-input>
  <pm-switch label="Unread only" size="sm" data-ref="only-unread"></pm-switch>
</div>
<div class="pm-master-detail" data-ref="panes">
  <div class="pm-stack pm-gap-3">
    <pm-pull-refresh label="Checking for new mail…" data-ref="pull">
      <pm-list label="Messages" divided bordered data-ref="list">
        <template each="messages" as="m">
          <pm-list-item heading="{{m.from}}" description="{{m.subject}}" value="{{m.id}}" interactive data-id="{{m.id}}">
            <pm-avatar slot="start" name="{{m.from}}" size="sm"></pm-avatar>
            <span slot="end" class="pm-stack pm-gap-1 pm-items-end">
              <span class="pm-text-xs pm-muted pm-nowrap" data-time>{{m.time}}</span>
              <span class="pm-cluster pm-gap-1">
                <pm-icon name="star" class="pm-text-warning" label="Starred" data-star hidden></pm-icon>
                <pm-badge tone="accent" data-new hidden="{{m.read}}">New</pm-badge>
              </span>
            </span>
            <pm-button slot="swipe-start" size="sm" tone="success" icon-start="archive" data-action="archive">Archive</pm-button>
            <pm-button slot="swipe-end" size="sm" tone="danger" icon-start="trash" data-action="delete">Delete</pm-button>
          </pm-list-item>
        </template>
      </pm-list>
    </pm-pull-refresh>
    <pm-empty-state icon="inbox" heading="Nothing here" description="No message matches this folder and search." bordered data-ref="none" hidden>
      <pm-button variant="outline" tone="neutral" data-action="clear">Show the whole inbox</pm-button>
    </pm-empty-state>
  </div>
  <div class="pm-sticky-side" style="--pm-sticky-top: 5rem">
    <pm-card data-ref="reader">
      <div class="pm-stack pm-gap-5">
        <div class="pm-cluster">
          <pm-button class="pm-detail-back" variant="ghost" tone="neutral" size="sm" icon icon-start="arrow-left" label="Back to the list" data-action="back"></pm-button>
          <span class="pm-spacer"></span>
          <pm-toolbar label="Message actions">
            <pm-toggle variant="ghost" size="sm" label="Starred" data-ref="star"><pm-icon name="star"></pm-icon></pm-toggle>
            <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="mail" label="Mark as unread" data-action="unread"></pm-button>
            <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="archive" label="Archive" data-action="archive"></pm-button>
            <pm-button variant="ghost" tone="danger" size="sm" icon icon-start="trash" label="Delete" data-action="delete"></pm-button>
          </pm-toolbar>
        </div>
        <div class="pm-stack pm-gap-1">
          <h2 class="pm-section-title" data-ref="subject">{{open.subject}}</h2>
          <span class="pm-cluster pm-gap-2"><pm-badge tone="neutral" data-ref="label">{{open.label}}</pm-badge><span class="pm-text-sm pm-muted" data-ref="time">{{open.time}}</span></span>
        </div>
        <div class="pm-cluster">
          <pm-avatar name="{{open.from}}" data-ref="avatar"></pm-avatar>
          <span class="pm-stack pm-gap-0 pm-grow"><strong data-ref="from">{{open.from}}</strong><span class="pm-text-sm pm-muted" data-ref="email">{{open.email}}</span></span>
        </div>
        <div class="pm-prose" data-size="sm" data-ref="body">
          <template each="open.body" as="line">
            <p>{{line}}</p>
          </template>
        </div>
        <div class="pm-cluster pm-gap-2" data-ref="files">
          <template each="open.files" as="file">
            <pm-tag icon-start="paperclip">{{file}}</pm-tag>
          </template>
        </div>
        <pm-divider></pm-divider>
        <form class="pm-stack pm-gap-3" method="post" novalidate data-ref="reply-form">
          <pm-textarea name="reply" label="Reply" rows="3" max-rows="8" placeholder="Write a reply…" data-ref="reply"></pm-textarea>
          <div class="pm-cluster pm-justify-end">
            <pm-button type="submit" icon-start="send">Send reply</pm-button>
          </div>
        </form>
      </div>
    </pm-card>
    <pm-empty-state icon="mail" heading="No message selected" description="Pick a message from the list to read it here." bordered data-ref="no-reader" hidden></pm-empty-state>
  </div>
</div>`;

const dialogs = `<pm-dialog heading="New message" data-ref="compose">
  <form class="pm-stack" method="post" novalidate id="compose-form" data-ref="compose-form">
    <pm-input name="to" label="To" type="email" placeholder="name@company.com" required data-ref="to"></pm-input>
    <pm-input name="subject" label="Subject" required data-ref="new-subject"></pm-input>
    <pm-textarea name="body" label="Message" rows="6" required data-ref="new-body"></pm-textarea>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-compose">Cancel</pm-button>
  <pm-button slot="footer" icon-start="send" type="submit" form="compose-form">Send</pm-button>
</pm-dialog>`;

export const inbox = definePattern({
  id: 'inbox',
  title: 'Inbox',
  category: 'Application',
  app: true,
  tags: ['mail', 'list', 'master-detail', 'search', 'swipe'],
  description: 'Mail with folders, search, a reading pane, reply and compose, star, archive and delete with undo, swipe actions and pull to refresh on phones.',
  source: shell('inbox', page, { after: dialogs }),
  data,
  behavior: setup,
});
