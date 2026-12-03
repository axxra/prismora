import type { Pattern } from './types';

export const onboarding: Pattern = {
  id: 'onboarding',
  title: 'Onboarding wizard',
  category: 'Flows',
  description: 'Multi-step setup: workspace details, goals, invite teammates and a finish screen, with progress and back/next.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-10); max-inline-size: 48rem">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="pm-eyebrow">Step 2 of 4</span>
    <h1 class="pm-text-3xl pm-heading">Set up your workspace</h1>
    <p class="pm-muted">You can change all of this later in Settings.</p>
  </div>
  <pm-steps label="Setup progress" current="1">
    <pm-step label="Account" status="complete"></pm-step>
    <pm-step label="Workspace"></pm-step>
    <pm-step label="Team"></pm-step>
    <pm-step label="Done"></pm-step>
  </pm-steps>
  <pm-card>
    <form class="pm-stack" method="post" action="/onboarding/workspace" style="--pm-gap: var(--pm-space-5)">
      <pm-input label="Workspace name" name="workspace" value="Analytical Engines" required></pm-input>
      <pm-input label="Workspace URL" name="slug" value="analytical-engines" hint="lumen.app/analytical-engines" required></pm-input>
      <pm-select label="What best describes your team?" name="team" placeholder="Choose one" required>
        <option value="product">Product and engineering</option>
        <option value="design">Design</option>
        <option value="marketing">Marketing</option>
        <option value="ops">Operations</option>
        <option value="other">Something else</option>
      </pm-select>
      <pm-toggle-group label="What do you want to do first?" name="goals" multiple value="plan,track" variant="outline">
        <pm-toggle value="plan">Plan a roadmap</pm-toggle>
        <pm-toggle value="track">Track tasks</pm-toggle>
        <pm-toggle value="measure">Measure launches</pm-toggle>
        <pm-toggle value="docs">Write docs</pm-toggle>
      </pm-toggle-group>
      <pm-file-upload label="Logo (optional)" name="logo" accept="image/*" hint="PNG or SVG, square works best."></pm-file-upload>
      <div class="pm-cluster">
        <pm-button variant="ghost" tone="neutral" icon-start="arrow-left" href="/sign-up">Back</pm-button>
        <span class="pm-spacer"></span>
        <pm-button variant="link" href="/dashboard">Skip for now</pm-button>
        <pm-button type="submit" icon-end="arrow-right">Continue</pm-button>
      </div>
    </form>
  </pm-card>
</main>`,
};

export const booking: Pattern = {
  id: 'booking',
  title: 'Appointment booking',
  category: 'Flows',
  description: 'Pick a service, a date on the calendar and a time slot, add details, and confirm with a booking summary.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-8); padding-block: var(--pm-space-10)">
  <div class="pm-cluster" style="--pm-gap: var(--pm-space-4)">
    <pm-avatar name="Riverside Clinic" size="lg" shape="square" tone="success"></pm-avatar>
    <div class="pm-stack" style="--pm-gap: var(--pm-space-1)">
      <h1 class="pm-text-3xl pm-heading">Book an appointment</h1>
      <p class="pm-muted">Riverside Clinic · 12 High Street · <pm-rating label="Clinic rating" value="4.8" readonly size="sm"></pm-rating></p>
    </div>
  </div>
  <div class="pm-split" data-side="end" style="--pm-side: 19rem; --pm-gap: var(--pm-space-8)">
    <form class="pm-stack" method="post" action="/bookings" style="--pm-gap: var(--pm-space-6)">
      <pm-radio-group label="Service" name="service" value="checkup">
        <pm-radio value="checkup">General check-up · 30 min · $60</pm-radio>
        <pm-radio value="physio">Physiotherapy · 45 min · $80</pm-radio>
        <pm-radio value="vaccine">Vaccination · 15 min · $25</pm-radio>
      </pm-radio-group>
      <div class="pm-split" style="--pm-side: 17rem; --pm-gap: var(--pm-space-6)">
        <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
          <span class="pm-weight-medium">Date</span>
          <pm-calendar value="2026-12-09" min="2026-12-03" max="2027-02-28" aria-label="Appointment date"></pm-calendar>
        </div>
        <pm-toggle-group label="Available times on Tue 9 Dec" name="time" value="10:30" required orientation="vertical" variant="outline">
          <pm-toggle value="09:00">9:00</pm-toggle>
          <pm-toggle value="10:30">10:30</pm-toggle>
          <pm-toggle value="11:15">11:15</pm-toggle>
          <pm-toggle value="14:00">14:00</pm-toggle>
          <pm-toggle value="16:45" disabled>16:45 (full)</pm-toggle>
        </pm-toggle-group>
      </div>
      <div class="pm-switcher" style="--pm-switch-at: 28rem">
        <pm-input label="Full name" name="name" autocomplete="name" required></pm-input>
        <pm-input label="Phone" type="tel" name="tel" autocomplete="tel" required></pm-input>
      </div>
      <pm-textarea label="Anything we should know? (optional)" name="notes" rows="3"></pm-textarea>
      <pm-checkbox name="reminder" checked label="Text me a reminder the day before"></pm-checkbox>
      <pm-button type="submit" size="lg" icon-start="calendar">Confirm booking</pm-button>
    </form>
    <aside aria-label="Booking summary" class="pm-stack" style="position: sticky; inset-block-start: var(--pm-space-6)">
      <pm-card heading="Your booking">
        <pm-list label="Summary">
          <pm-list-item icon-start="activity" heading="General check-up" description="30 minutes"></pm-list-item>
          <pm-list-item icon-start="calendar" heading="Tue 9 December" description="10:30–11:00"></pm-list-item>
          <pm-list-item icon-start="map-pin" heading="Riverside Clinic" description="12 High Street"></pm-list-item>
        </pm-list>
        <pm-alert tone="info" icon="info">Free cancellation up to 24 hours before.</pm-alert>
        <div slot="footer" class="pm-cluster" style="justify-content: space-between"><span class="pm-muted">Total</span><span class="pm-text-xl pm-weight-semibold">$60</span></div>
      </pm-card>
    </aside>
  </div>
</main>`,
};
