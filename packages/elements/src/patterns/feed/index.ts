import { phoneApp } from '../phone';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Neighbourhood</h1>
    <p class="pm-text-sm pm-muted">What is happening on your streets today.</p>
  </div>
  <div class="pm-page-actions">
    <pm-button variant="outline" tone="neutral" icon-start="refresh" data-action="refresh" data-ref="refresh">Refresh</pm-button>
  </div>
</div>
<ul class="pm-scroll-x" role="list" aria-label="People near you" style="--pm-col: 4.5rem">
  <template each="people" as="p">
    <li class="pm-stack pm-gap-1 pm-items-center">
      <pm-toggle variant="ghost" label="Only posts by {{p.name}}" data-person="{{p.name}}"><pm-avatar name="{{p.name}}" size="md"></pm-avatar></pm-toggle>
      <span class="pm-text-xs pm-muted pm-truncate pm-full pm-text-center" aria-hidden="true">{{p.name}}</span>
    </li>
  </template>
</ul>
<pm-card size="sm">
  <div class="pm-cluster pm-gap-3">
    <pm-avatar name="{{me}}" size="sm"></pm-avatar>
    <pm-button class="pm-grow" variant="soft" tone="neutral" icon-start="edit" data-action="compose">Share something with your neighbours</pm-button>
  </div>
</pm-card>
<div class="pm-cluster">
  <pm-segmented label="Show posts" value="all" size="sm" data-ref="view">
    <pm-segment value="all">For you</pm-segment>
    <pm-segment value="following">Following</pm-segment>
  </pm-segmented>
  <span class="pm-spacer"></span>
  <span class="pm-cluster pm-gap-1" data-ref="person-filter" hidden>
    <span class="pm-text-sm pm-muted">Posts by <strong data-ref="person-name"></strong></span>
    <pm-button variant="link" size="sm" data-action="everyone">Show everyone</pm-button>
  </span>
</div>
<section class="pm-stack" data-state="ready" data-ref="region" aria-label="Posts">
  <pm-pull-refresh label="Looking for new posts…" data-show="ready" data-ref="pull">
    <div class="pm-stack pm-gap-4" data-ref="posts">
      <template each="posts" as="post">
        <pm-card data-post="{{post.id}}" data-author="{{post.author}}" data-group="{{post.group}}">
          <article class="pm-stack pm-gap-3" aria-label="Post by {{post.author}}">
            <div class="pm-cluster pm-gap-3">
              <pm-avatar name="{{post.author}}" size="sm"></pm-avatar>
              <span class="pm-stack pm-gap-0 pm-grow"><strong>{{post.author}}</strong><span class="pm-text-xs pm-muted">{{post.place}} · {{post.time}}</span></span>
            </div>
            <p>{{post.text}}</p>
            <template if="post.photo">
              <div class="pm-art" data-size="cover" data-tone="{{post.photo.tone}}" role="img" aria-label="{{post.photo.label}}"><pm-icon name="{{post.photo.icon}}"></pm-icon></div>
            </template>
            <div class="pm-cluster pm-gap-2">
              <pm-toggle size="sm" variant="ghost" pressed="{{post.liked}}" data-like><pm-icon name="heart"></pm-icon><span>{{post.likes}}</span><span class="pm-visually-hidden"> likes</span></pm-toggle>
              <pm-button variant="ghost" tone="neutral" size="sm" icon-start="message-circle" data-action="comments" data-comments>{{post.commentCount}}</pm-button>
              <span class="pm-spacer"></span>
              <pm-share-button variant="ghost" size="sm" icon-only label="Share the post by {{post.author}}" share-title="Post by {{post.author}}" text="{{post.text}}"></pm-share-button>
            </div>
          </article>
        </pm-card>
      </template>
    </div>
  </pm-pull-refresh>
  <div class="pm-stack pm-items-center" data-show="ready">
    <pm-button variant="outline" tone="neutral" icon-start="chevron-down" data-action="more" data-ref="more">Load more</pm-button>
    <p class="pm-text-sm pm-muted" data-ref="end" hidden>You are all caught up.</p>
  </div>
  <div class="pm-stack" data-show="loading" role="status" aria-label="Loading posts">
    <pm-card><pm-skeleton shape="text" lines="3"></pm-skeleton></pm-card>
    <pm-card><pm-skeleton height="12rem"></pm-skeleton></pm-card>
  </div>
  <pm-empty-state data-show="empty" bordered icon="users" heading="Nothing from people you follow yet" heading-level="2" description="Follow neighbours from For you, or write the first post yourself.">
    <pm-button variant="outline" tone="neutral" data-action="for-you">Show For you</pm-button>
  </pm-empty-state>
  <pm-alert live data-show="error" tone="danger" heading="The feed could not be loaded">
    Check your connection. Posts you have written are kept.
    <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="retry">Try again</pm-button>
  </pm-alert>
</section>`;

const after = `<pm-dialog mobile heading="Comments" data-ref="comments">
  <div class="pm-stack">
    <pm-list label="Comments" divided data-ref="thread"></pm-list>
    <p class="pm-muted" data-ref="no-comments" hidden>No comments yet. Be the first.</p>
    <form class="pm-cluster pm-items-start" method="post" novalidate data-ref="reply-form">
      <pm-input class="pm-grow" name="reply" label="Your comment" hide-label placeholder="Write a comment…" data-ref="reply"></pm-input>
      <pm-button type="submit" icon icon-start="send" label="Send the comment"></pm-button>
    </form>
  </div>
</pm-dialog>
<pm-dialog mobile heading="New post" description="Seen by people in your neighbourhood." data-ref="compose">
  <form class="pm-stack" method="post" novalidate data-ref="compose-form">
    <pm-textarea name="text" label="What is happening?" rows="4" maxlength="500" show-count required data-ref="draft"></pm-textarea>
  </form>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-compose">Cancel</pm-button>
  <pm-button slot="footer" icon-start="send" data-action="publish">Post</pm-button>
</pm-dialog>`;

export const feed = definePattern({
  id: 'feed',
  title: 'Feed',
  category: 'Phone',
  app: true,
  tags: ['phone', 'feed', 'social', 'pull to refresh', 'sheet', 'states'],
  description: 'A phone-first neighbourhood feed: people to filter by, likes, comments and new posts in sheets, pull to refresh, load more, and loading, empty and error states.',
  states: ['loading', 'empty', 'error'],
  source: phoneApp('feed', page, { after }),
  data,
  behavior: setup,
});
