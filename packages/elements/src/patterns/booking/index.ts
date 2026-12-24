import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${siteHeader()}
<main class="pm-site-section" data-space="sm">
  <div class="pm-site-intro" data-ref="intro">
    <span class="pm-eyebrow">Book a call</span>
    <h1>Pick a time that suits you</h1>
    <p class="pm-lead">Choose what you need, a day and a time. You get a confirmation and a calendar file.</p>
  </div>
  <form class="pm-split" data-side="end" method="post" novalidate style="--pm-side: 22rem; --pm-gap: var(--pm-space-8)" data-ref="form">
    <div class="pm-stack pm-gap-6">
      <pm-radio-group name="service" label="1. What do you need?" variant="card" value="{{service}}" data-ref="service">
        <template each="services" as="option">
          <pm-radio value="{{option.value}}" description="{{option.description}}">{{option.label}}</pm-radio>
        </template>
      </pm-radio-group>
      <div class="pm-split">
      <section class="pm-stack pm-gap-3" aria-labelledby="day-title">
        <h2 id="day-title" class="pm-text-sm pm-weight-medium">2. Which day?</h2>
        <pm-card size="sm"><div class="pm-cluster pm-justify-center"><pm-calendar value="{{date}}" min="{{date}}" data-ref="calendar"></pm-calendar></div></pm-card>
      </section>
      <section class="pm-stack pm-gap-3" aria-labelledby="time-title">
        <div class="pm-cluster">
          <h2 id="time-title" class="pm-text-sm pm-weight-medium">3. What time?</h2>
          <span class="pm-spacer"></span>
          <span class="pm-text-xs pm-muted" data-ref="free"></span>
        </div>
        <div class="pm-cluster pm-gap-2" role="group" aria-labelledby="time-title" data-ref="slots">
          <template each="slots" as="slot">
            <pm-toggle value="{{slot.time}}" disabled="{{slot.taken}}">{{slot.time}}</pm-toggle>
          </template>
        </div>
        <p class="pm-text-sm pm-text-danger" role="alert" data-ref="time-error" hidden>Choose a time.</p>
        <pm-empty-state icon="calendar" heading="No free time on this day" description="Pick another day, or a shorter call." bordered data-ref="full" hidden></pm-empty-state>
      </section>
      </div>
      <section class="pm-stack pm-gap-3" aria-labelledby="details-title">
        <h2 id="details-title" class="pm-text-sm pm-weight-medium">4. Your details</h2>
        <div class="pm-field-row">
          <pm-input label="Name" name="name" autocomplete="name" required data-ref="name"></pm-input>
          <pm-input label="Work email" type="email" name="email" autocomplete="email" icon-start="mail" required data-ref="email"></pm-input>
        </div>
        <pm-textarea label="Anything we should know?" name="notes" rows="3" maxlength="500" show-count data-ref="notes"></pm-textarea>
      </section>
    </div>
    <aside class="pm-sticky-side" aria-label="Your booking" style="--pm-sticky-top: 5rem">
      <pm-card heading="Your booking">
        <div class="pm-stack">
          <pm-list divided label="Your booking">
            <pm-list-item icon-start="message-circle" heading="{{serviceText}}" description="{{lengthText}}" data-ref="sum-service"></pm-list-item>
            <pm-list-item icon-start="calendar" heading="{{dateText}}" description="Day" data-ref="sum-date"></pm-list-item>
            <pm-list-item icon-start="clock" heading="Not chosen yet" description="Time, in your time zone" data-ref="sum-time"></pm-list-item>
          </pm-list>
          <div class="pm-cluster pm-justify-between pm-text-lg pm-weight-semibold"><span>Price</span><span data-ref="price">{{price}}</span></div>
          <pm-alert live tone="danger" heading="The time was not booked" data-ref="failed" hidden>Nothing you typed is lost. Check your connection and try again.</pm-alert>
          <pm-button class="pm-full" type="submit" size="lg" icon-start="calendar-check" data-ref="submit">Confirm booking</pm-button>
          <p class="pm-text-xs pm-muted">Free to move or cancel up to 24 hours before.</p>
        </div>
      </pm-card>
    </aside>
  </form>
  <pm-result class="pm-measure" status="success" heading="You are booked" heading-level="1" data-ref="done" hidden>
    <pm-button icon-start="download" data-action="calendar">Add to my calendar</pm-button>
    <pm-button variant="ghost" tone="neutral" data-action="again">Book another</pm-button>
  </pm-result>
</main>
${siteFooter}
</div>`;

export const booking = definePattern({
  id: 'booking',
  title: 'Appointment booking',
  category: 'Flows',
  tags: ['booking', 'calendar', 'time slots', 'form', 'validation'],
  description: 'Book an appointment: a service, a day on a calendar, the free times of that day, checked details, a summary that follows, and a calendar file.',
  source: page,
  data,
  behavior: setup,
});
