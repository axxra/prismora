import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <pm-breadcrumb label="Breadcrumb">
        <pm-breadcrumb-item href="/settings">Settings</pm-breadcrumb-item>
        <pm-breadcrumb-item current>Audit log</pm-breadcrumb-item>
      </pm-breadcrumb>
      <h1 class="pm-page-title">Audit log</h1>
      <p class="pm-text-sm pm-muted">Who did what in this workspace, and when. Events are kept for {{retention}} days.</p>
    </div>
    <div class="pm-page-actions">
      <pm-button data-show="ready loading" variant="outline" tone="neutral" icon-start="download" data-action="export">Export CSV</pm-button>
    </div>
  </header>
  <section class="pm-section" aria-label="Events">
    <pm-filter-bar label="Search events" placeholder="Action, target or IP address" data-ref="filters">
      <pm-select label="Who" hide-label value="all" options="{{actors}}" data-ref="actor"></pm-select>
      <pm-select label="Area" hide-label value="all" options="{{areas}}" data-ref="area"></pm-select>
      <pm-segmented label="Result" value="all" data-ref="result">
        <pm-segment value="all">All</pm-segment>
        <pm-segment value="Failed">Failed</pm-segment>
      </pm-segmented>
      <pm-date-picker label="Dates" hide-label range placeholder="Any date" data-ref="dates"></pm-date-picker>
      <pm-button slot="end" variant="ghost" tone="neutral" icon icon-start="refresh" label="Refresh" data-action="refresh"></pm-button>
    </pm-filter-bar>
    <pm-data-table data-show="ready" data-ref="table" label="Audit events" row-key="id" row-clickable column-picker stack="auto" page-size="12" page-sizes="[12,25,50]" columns="{{columns}}" rows="{{entries}}">
      <span slot="toolbar" class="pm-text-sm pm-muted" role="status" data-ref="summary">{{summary}}</span>
    </pm-data-table>
    <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Loading events">
      <pm-skeleton shape="text" lines="2"></pm-skeleton>
      <pm-skeleton height="16rem"></pm-skeleton>
    </div>
    <pm-empty-state data-show="empty" bordered icon="search" heading="No events match" heading-level="2" description="Try another person, area or date range, or fewer words.">
      <pm-button variant="outline" tone="neutral" data-action="clear">Clear filters</pm-button>
    </pm-empty-state>
    <pm-alert live data-show="error" tone="danger" heading="The audit log could not be loaded">
      The server did not answer. Your filters are kept.
      <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="refresh">Try again</pm-button>
    </pm-alert>
  </section>
</div>`;

const detail = `<div class="pm-stack pm-gap-5">
  <header class="pm-cluster pm-items-start">
    <div class="pm-stack pm-gap-1 pm-grow">
      <h2 class="pm-section-title pm-font-mono" data-ref="detail-action">Event</h2>
      <span class="pm-text-sm pm-muted" data-ref="detail-time"></span>
    </div>
    <pm-badge data-ref="detail-result">Success</pm-badge>
    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="x" label="Close event" data-action="close-detail"></pm-button>
  </header>
  <div class="pm-cluster">
    <pm-avatar data-ref="detail-avatar" name="Someone"></pm-avatar>
    <div class="pm-stack pm-gap-0 pm-grow">
      <strong data-ref="detail-actor"></strong>
      <span class="pm-text-sm pm-muted" data-ref="detail-email"></span>
    </div>
  </div>
  <pm-description-list divided label="Event details">
    <pm-description-item label="Area"><span data-ref="detail-area"></span></pm-description-item>
    <pm-description-item label="Target"><span data-ref="detail-target"></span></pm-description-item>
    <pm-description-item label="IP address"><span class="pm-font-mono" data-ref="detail-ip"></span></pm-description-item>
    <pm-description-item label="Location"><span data-ref="detail-location"></span></pm-description-item>
  </pm-description-list>
  <pm-code-block label="Event JSON" language="json" wrap data-ref="detail-json"></pm-code-block>
  <div class="pm-action-bar">
    <pm-button variant="outline" tone="neutral" icon-start="filter" data-action="same-actor">Only this person</pm-button>
  </div>
</div>`;

export const auditLog = definePattern({
  id: 'audit-log',
  title: 'Audit log',
  category: 'Application',
  app: true,
  tags: ['table', 'filters', 'security', 'detail pane', 'states'],
  description: 'Who did what and when: a searchable, filterable table of workspace events, a detail pane with the raw JSON, CSV export and every state.',
  states: ['loading', 'empty', 'error'],
  source: shell('audit-log', page, { back: '/settings', detail: { label: 'Event', content: detail } }),
  data,
  behavior: setup,
});
