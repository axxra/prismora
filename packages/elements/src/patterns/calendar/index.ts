import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-6" data-state="ready" data-ref="region">
  <header class="pm-page-header">
    <div>
      <h1 class="pm-page-title">Calendar</h1>
      <p class="pm-text-sm pm-muted">Meetings, customer calls and launches for the whole team.</p>
    </div>
    <div class="pm-page-actions">
      <pm-button data-show="ready loading" variant="outline" tone="neutral" icon-start="download" data-action="export">Export</pm-button>
      <pm-button icon-start="plus" data-action="new">New event</pm-button>
    </div>
  </header>
  <div class="pm-split" data-side="end" style="--pm-side: 17rem">
    <div class="pm-stack">
      <pm-scheduler data-show="ready" label="Team calendar" view="month" date="{{date}}" start-hour="7" end-hour="20" height="40rem" events="{{events}}" data-ref="scheduler"></pm-scheduler>
      <div class="pm-card pm-stack" data-show="loading" role="status" aria-label="Loading events">
        <pm-skeleton shape="text" lines="1"></pm-skeleton>
        <pm-skeleton height="28rem"></pm-skeleton>
      </div>
      <pm-empty-state data-show="empty" bordered icon="calendar" heading="No calendar is shown" heading-level="2" description="Choose at least one calendar to see its events.">
        <pm-button variant="outline" tone="neutral" data-action="show-all">Show every calendar</pm-button>
      </pm-empty-state>
      <pm-alert live data-show="error" tone="danger" heading="Events could not be loaded">
        The calendar server did not answer. Nothing you added is lost.
        <pm-button slot="actions" size="sm" tone="danger" variant="outline" data-action="refresh">Try again</pm-button>
      </pm-alert>
    </div>
    <aside class="pm-stack" aria-label="Calendars and upcoming events">
      <pm-card size="sm">
        <pm-checkbox-group label="Calendars" value="{{shown}}" data-ref="calendars">
          <template each="calendars" as="cal">
            <pm-choice value="{{cal.value}}">{{cal.label}}</pm-choice>
          </template>
        </pm-checkbox-group>
      </pm-card>
      <pm-card data-show="ready empty" size="sm" heading="Upcoming">
        <pm-scroll-area label="Upcoming events" style="--pm-scroll-height: 20rem">
          <pm-list label="Upcoming events" divided data-ref="upcoming">
            <template each="upcoming" as="item">
              <pm-list-item interactive heading="{{item.title}}" description="{{item.when}}" icon-start="clock" data-id="{{item.id}}"></pm-list-item>
            </template>
          </pm-list>
          <p class="pm-text-sm pm-muted" data-ref="upcoming-none" hidden>Nothing coming up in the calendars shown.</p>
        </pm-scroll-area>
      </pm-card>
    </aside>
  </div>
</div>`;

const after = `<pm-dialog heading="New event" data-ref="event-dialog">
  <form class="pm-stack" method="post" novalidate id="event-form" data-ref="event-form">
    <pm-input name="title" label="Title" required placeholder="What is happening" data-ref="ev-title"></pm-input>
    <pm-select name="calendar" label="Calendar" value="team" options="{{calendarOptions}}" data-ref="ev-calendar"></pm-select>
    <div class="pm-field-row">
      <pm-date-picker name="date" label="First day" required data-ref="ev-date"></pm-date-picker>
      <pm-date-picker name="until" label="Last day" required data-ref="ev-until"></pm-date-picker>
    </div>
    <pm-switch name="all-day" label="All day" data-ref="ev-all-day"></pm-switch>
    <div class="pm-field-row">
      <pm-time-picker name="start" label="Starts" step="15" value="09:00" required data-ref="ev-start"></pm-time-picker>
      <pm-time-picker name="end" label="Ends" step="15" value="10:00" required data-ref="ev-end"></pm-time-picker>
    </div>
    <pm-input name="where" label="Where" placeholder="Room, address or link" data-ref="ev-where"></pm-input>
  </form>
  <pm-button slot="footer" variant="ghost" tone="danger" icon-start="trash" data-action="delete-event" data-ref="ev-delete" hidden>Delete</pm-button>
  <pm-button slot="footer" variant="outline" tone="neutral" data-action="close-event">Cancel</pm-button>
  <pm-button slot="footer" type="submit" form="event-form">Save</pm-button>
</pm-dialog>`;

export const calendar = definePattern({
  id: 'calendar',
  title: 'Calendar',
  category: 'Application',
  app: true,
  tags: ['calendar', 'scheduler', 'month view', 'form', 'states'],
  description: 'A month, week and day calendar with calendars to show or hide, upcoming events, and a dialog to add, move, edit and delete events.',
  states: ['loading', 'empty', 'error'],
  source: shell('calendar', page, { after }),
  data,
  behavior: setup,
});
