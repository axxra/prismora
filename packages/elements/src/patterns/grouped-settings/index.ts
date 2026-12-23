import { phoneApp } from '../phone';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<header class="pm-page-header">
  <div>
    <h1 class="pm-page-title">Settings</h1>
  </div>
</header>
<pm-input type="search" label="Search settings" hide-label placeholder="Search settings" icon-start="search" clearable data-ref="search"></pm-input>
<pm-list label="Your account" bordered data-ref="profile">
  <pm-list-item heading="{{person.name}}" icon-end="chevron-right" href="/profile">
    <pm-avatar slot="start" name="{{person.name}}" size="lg"></pm-avatar>
    <span class="pm-text-sm pm-muted">{{person.email}} · profile, password and sign-in</span>
  </pm-list-item>
</pm-list>
<template each="groups" as="group">
  <section class="pm-section pm-gap-2" data-group="{{group.id}}" data-title="{{group.title}}" aria-labelledby="group-{{group.id}}">
    <h2 class="pm-text-xs pm-uppercase pm-tracking-wide pm-muted pm-weight-medium" id="group-{{group.id}}">{{group.title}}</h2>
    <pm-list label="{{group.title}}" bordered divided>
      <template each="group.toggles" as="row">
        <pm-list-item heading="{{row.heading}}" icon-start="{{row.icon}}" data-row="{{row.id}}">
          <template if="row.description"><span class="pm-text-sm pm-muted">{{row.description}}</span></template>
          <pm-switch slot="end" label="{{row.heading}}" hide-label checked="{{row.on}}" data-setting="{{row.id}}"></pm-switch>
        </pm-list-item>
      </template>
      <template each="group.choices" as="row">
        <pm-list-item interactive heading="{{row.heading}}" icon-start="{{row.icon}}" icon-end="chevron-right" data-row="{{row.id}}" data-action="choose" data-id="{{row.id}}">
          <template if="row.description"><span class="pm-text-sm pm-muted">{{row.description}}</span></template>
          <span slot="end" class="pm-text-sm pm-muted" data-value="{{row.id}}">{{row.value}}</span>
        </pm-list-item>
      </template>
      <template each="group.links" as="row">
        <pm-list-item heading="{{row.heading}}" icon-start="{{row.icon}}" icon-end="chevron-right" href="{{row.href}}" data-row="{{row.id}}">
          <span slot="end" class="pm-text-sm pm-muted">{{row.value}}</span>
        </pm-list-item>
      </template>
    </pm-list>
    <template if="group.note">
      <p class="pm-text-xs pm-muted">{{group.note}}</p>
    </template>
  </section>
</template>
<pm-empty-state icon="search" heading="No setting matches" heading-level="2" description="Try another word, such as sound, language or storage." bordered data-ref="none" hidden>
  <pm-button variant="outline" tone="neutral" data-action="clear-search">Clear the search</pm-button>
</pm-empty-state>
<pm-list label="Sign out" bordered data-ref="account">
  <pm-list-item interactive tone="danger" heading="Sign out" icon-start="log-out" data-action="sign-out"></pm-list-item>
</pm-list>`;

const after = `<pm-dialog mobile heading="Choose" data-ref="choice">
  <pm-radio-group label="Choose" hide-label data-ref="options"></pm-radio-group>
</pm-dialog>
<pm-dialog mobile heading="Storage" description="On this phone" data-ref="storage">
  <div class="pm-stack">
    <pm-meter label="Space used by Juno" value="30" high="80" optimum="10" data-ref="meter"></pm-meter>
    <pm-description-list divided label="What takes the space">
      <pm-description-item label="Cache"><span data-ref="cache">{{storage.cache}} MB</span></pm-description-item>
      <pm-description-item label="Downloads">{{storage.downloads}} MB</pm-description-item>
    </pm-description-list>
    <p class="pm-text-sm pm-muted">The cache fills again as you use the app. Downloads stay until you remove them.</p>
  </div>
  <pm-button slot="footer" variant="ghost" tone="neutral" data-action="close-storage">Done</pm-button>
  <pm-button slot="footer" tone="danger" variant="soft" icon-start="trash" data-action="clear-cache" data-ref="clear-cache">Clear cache</pm-button>
</pm-dialog>
<pm-dialog mobile heading="Sign out of Juno?" description="Your settings stay on this phone." data-ref="sign-out">
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="cancel-sign-out">Cancel</pm-button>
  <pm-button slot="footer" tone="danger" data-action="confirm-sign-out">Sign out</pm-button>
</pm-dialog>`;

export const groupedSettings = definePattern({
  id: 'grouped-settings',
  title: 'Grouped settings',
  category: 'Phone',
  app: true,
  tags: ['phone', 'settings', 'grouped list', 'switches', 'bottom sheet', 'search'],
  description: 'Settings in grouped lists, as phones draw them: switches with undo, choices in a sheet, storage that can be cleared, search, and sign-out.',
  source: phoneApp('account', page, { after }),
  data,
  behavior: setup,
});
