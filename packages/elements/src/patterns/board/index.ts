import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <pm-breadcrumb label="Breadcrumb">
        <pm-breadcrumb-item href="/dashboard">Overview</pm-breadcrumb-item>
        <pm-breadcrumb-item current>Projects</pm-breadcrumb-item>
      </pm-breadcrumb>
      <h1 class="pm-page-title">Website relaunch</h1>
      <p class="pm-text-sm pm-muted">Sprint 14 · ends December 11</p>
    </div>
    <div class="pm-page-actions">
      <pm-avatar-group label="Team" max="4" size="sm">
        <template each="team" as="person">
          <pm-avatar name="{{person}}"></pm-avatar>
        </template>
      </pm-avatar-group>
      <pm-button icon-start="plus" data-action="new">Add task</pm-button>
    </div>
  </header>
  <pm-skeleton data-show="loading" height="4.5rem"></pm-skeleton>
  <pm-card data-show="ready empty" size="sm">
    <pm-progress label="Sprint progress" value="{{progress}}" tone="success" show-value data-ref="progress"></pm-progress>
    <span class="pm-text-sm pm-muted" data-ref="progress-text">{{progressText}}</span>
  </pm-card>
  <section class="pm-section" aria-label="Tasks">
    <div class="pm-filter-bar">
      <pm-segmented label="View" value="board" size="sm" data-ref="view">
        <pm-segment value="board"><pm-icon name="columns"></pm-icon> Board</pm-segment>
        <pm-segment value="list"><pm-icon name="list"></pm-icon> List</pm-segment>
      </pm-segmented>
      <div class="pm-filter-group" style="--pm-filter-min: 34rem">
        <pm-input type="search" label="Search tasks" hide-label placeholder="Title, id or owner" icon-start="search" size="sm" clearable data-ref="search"></pm-input>
        <pm-select label="Owner" hide-label size="sm" value="all" options="{{owners}}" data-ref="owner"></pm-select>
        <pm-select label="Label" hide-label size="sm" value="all" options="{{labels}}" data-ref="label"></pm-select>
      </div>
      <span class="pm-text-sm pm-muted" role="status" data-show="ready empty" data-ref="summary">{{summary}}</span>
      <pm-button variant="link" size="sm" data-action="clear" data-ref="clear" hidden>Clear filters</pm-button>
    </div>
    <div class="pm-stack">
      <div data-show="ready" data-ref="views">
        <pm-kanban label="Website relaunch tasks" heading-level="2" addable columns="{{columns}}" items="{{tasks}}" data-ref="board"></pm-kanban>
        <pm-data-table label="Website relaunch tasks" row-key="id" row-clickable stack="auto" page-size="10" columns="{{listColumns}}" rows="{{rows}}" data-ref="list" hidden></pm-data-table>
      </div>
      <div class="pm-grid" data-show="loading" role="status" aria-label="Loading tasks">
        <pm-skeleton height="18rem"></pm-skeleton>
        <pm-skeleton height="18rem"></pm-skeleton>
        <pm-skeleton height="18rem"></pm-skeleton>
        <pm-skeleton height="18rem"></pm-skeleton>
      </div>
      <pm-empty-state data-show="empty" bordered icon="search" heading="No tasks match" heading-level="2" description="Try another owner or label, or fewer words.">
        <pm-button variant="outline" tone="neutral" data-action="clear">Clear filters</pm-button>
      </pm-empty-state>
    </div>
  </section>
</div>`;

const detail = `<div class="pm-stack pm-gap-5">
  <header class="pm-cluster pm-items-start">
    <div class="pm-stack pm-gap-1 pm-grow">
      <span class="pm-text-sm pm-muted" data-ref="detail-id"></span>
      <h2 class="pm-section-title" data-ref="detail-title">Task</h2>
    </div>
    <pm-button variant="ghost" tone="neutral" size="sm" icon icon-start="x" label="Close task" data-action="close-detail"></pm-button>
  </header>
  <p class="pm-muted" data-ref="detail-text"></p>
  <pm-select label="Stage" options="{{stages}}" data-ref="detail-stage"></pm-select>
  <pm-description-list divided label="Task details">
    <pm-description-item label="Owner">
      <span class="pm-cluster"><pm-avatar size="sm" name="Owner" data-ref="detail-avatar"></pm-avatar><span data-ref="detail-owner"></span></span>
    </pm-description-item>
    <pm-description-item label="Priority"><pm-badge data-ref="detail-priority">Medium</pm-badge></pm-description-item>
    <pm-description-item label="Label"><span data-ref="detail-label"></span></pm-description-item>
    <pm-description-item label="Due"><span data-ref="detail-due"></span></pm-description-item>
    <pm-description-item label="Estimate"><span data-ref="detail-points"></span></pm-description-item>
  </pm-description-list>
  <div class="pm-stack pm-gap-3">
    <pm-progress label="Steps" value="0" size="sm" show-value data-ref="detail-progress"></pm-progress>
    <div class="pm-stack pm-gap-2" role="group" aria-label="Steps" data-ref="detail-steps"></div>
  </div>
  <div class="pm-action-bar">
    <pm-button variant="outline" tone="danger" data-action="delete">Delete</pm-button>
    <pm-button icon-start="check" data-action="finish" data-ref="finish">Mark as done</pm-button>
  </div>
</div>`;

const after = `<pm-dialog heading="Add a task" description="It goes to the top of the stage you pick." data-ref="new-task">
  <form class="pm-stack" method="post" data-ref="new-form">
    <pm-input name="title" label="Title" placeholder="What needs doing?" required></pm-input>
    <pm-textarea name="text" label="Details" rows="2" placeholder="One or two sentences"></pm-textarea>
    <div class="pm-field-row">
      <pm-select name="column" label="Stage" value="backlog" options="{{stages}}" data-ref="new-stage"></pm-select>
      <pm-select name="assignee" label="Owner" value="Ada Lovelace" options="{{people}}"></pm-select>
    </div>
    <div class="pm-field-row">
      <pm-select name="label" label="Label" value="Engineering" options="{{labelOptions}}"></pm-select>
      <pm-select name="priority" label="Priority" value="Medium" options="{{priorities}}"></pm-select>
    </div>
    <div class="pm-cluster pm-justify-end">
      <pm-button type="button" variant="outline" tone="neutral" data-action="cancel-new">Cancel</pm-button>
      <pm-button type="submit">Add task</pm-button>
    </div>
  </form>
</pm-dialog>`;

export const board = definePattern({
  id: 'board',
  title: 'Project board',
  category: 'Application',
  app: true,
  tags: ['kanban', 'drag and drop', 'filters', 'detail pane', 'table', 'states'],
  description: 'Kanban board from data: drag cards with mouse, touch or keyboard, filter by owner and label, switch to a sortable list, open a task pane, add and finish tasks.',
  states: ['loading', 'empty'],
  source: shell('projects', page, { back: '/dashboard', detail: { label: 'Task', content: detail }, after }),
  data,
  behavior: setup,
});
