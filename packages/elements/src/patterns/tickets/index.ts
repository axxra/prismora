import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <h1 class="pm-page-title">Support tickets</h1>
      <p class="pm-text-sm pm-muted">Questions and problems from customers, by email and from the help widget.</p>
    </div>
    <div class="pm-page-actions">
      <pm-button variant="outline" tone="neutral" icon-start="refresh" data-action="refresh">Refresh</pm-button>
    </div>
  </header>
  <div class="pm-bento pm-gap-3" data-show="ready empty">
    <template each="stats" as="stat">
      <pm-card size="sm" data-span="3" data-stat="{{stat.id}}">
        <pm-stat label="{{stat.label}}" value="{{stat.value}}" icon="{{stat.icon}}" description="{{stat.note}}"></pm-stat>
      </pm-card>
    </template>
  </div>
  <div class="pm-bento pm-gap-3" data-show="loading" aria-hidden="true">
    <pm-skeleton data-span="3" height="6rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="6rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="6rem"></pm-skeleton>
    <pm-skeleton data-span="3" height="6rem"></pm-skeleton>
  </div>
  <section class="pm-section pm-stack pm-gap-3" aria-label="Ticket list">
    <pm-filter-bar label="Search tickets" placeholder="Subject, customer or number" data-ref="filters">
      <pm-select label="Status" hide-label value="all" options="{{statusOptions}}" data-ref="status"></pm-select>
      <pm-select label="Priority" hide-label value="all" options="{{priorityOptions}}" data-ref="priority"></pm-select>
      <pm-switch slot="end" label="Mine only" data-ref="mine"></pm-switch>
    </pm-filter-bar>
    <pm-bulk-bar count="0" sticky data-ref="bulk">
      <pm-button size="sm" variant="soft" icon-start="user-check" data-action="assign-me">Assign to me</pm-button>
      <pm-button size="sm" variant="soft" tone="neutral" icon-start="check" data-action="close-selected">Close</pm-button>
    </pm-bulk-bar>
    <pm-data-table data-show="ready" label="Tickets" row-key="id" selectable row-clickable stack="auto" page-size="10" columns="{{columns}}" rows="{{tickets}}" data-ref="table">
      <span slot="toolbar" class="pm-text-sm pm-muted" role="status" data-ref="summary">{{summary}}</span>
    </pm-data-table>
    <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Loading tickets">
      <pm-skeleton shape="text" lines="2"></pm-skeleton>
      <pm-skeleton height="16rem"></pm-skeleton>
    </div>
    <pm-empty-state data-show="empty" bordered icon="inbox" heading="No tickets match" heading-level="2" description="Try another status or priority, or fewer words.">
      <pm-button variant="outline" tone="neutral" data-action="clear">Clear filters</pm-button>
    </pm-empty-state>
    <pm-alert live data-show="error" tone="danger" heading="Tickets could not be loaded">
      The help desk did not answer. Your filters are kept.
      <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="refresh">Try again</pm-button>
    </pm-alert>
  </section>
</div>`;

const detail = `<div class="pm-stack pm-gap-4">
  <header class="pm-cluster pm-items-start">
    <div class="pm-stack pm-gap-1 pm-grow">
      <h2 class="pm-section-title" data-ref="detail-subject">Ticket</h2>
      <span class="pm-text-sm pm-muted" data-ref="detail-meta"></span>
    </div>
    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="x" label="Close ticket pane" data-action="close-detail"></pm-button>
  </header>
  <div class="pm-field-row">
    <pm-select label="Status" size="sm" options="{{statuses}}" value="Open" data-ref="detail-status"></pm-select>
    <pm-select label="Priority" size="sm" options="{{priorities}}" value="Normal" data-ref="detail-priority"></pm-select>
  </div>
  <pm-select label="Assignee" size="sm" options="{{assignees}}" value="Unassigned" data-ref="detail-assignee"></pm-select>
  <pm-chat label="Conversation" data-ref="thread"></pm-chat>
  <pm-composer label="Reply to the customer" placeholder="Write a reply" maxlength="2000" data-ref="composer"></pm-composer>
</div>`;

export const tickets = definePattern({
  id: 'tickets',
  title: 'Support tickets',
  category: 'Application',
  app: true,
  tags: ['support', 'table', 'filters', 'bulk actions', 'detail pane', 'chat', 'states'],
  description: 'Support tickets filtered by status, priority and owner, bulk assign and close, and a detail pane with the conversation, a reply box and ticket fields.',
  states: ['loading', 'empty', 'error'],
  source: shell('tickets', page, { detail: { label: 'Ticket', content: detail } }),
  data,
  behavior: setup,
});
