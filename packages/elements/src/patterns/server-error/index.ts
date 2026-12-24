import { definePattern } from '../types';
import { displayCorner } from '../display-settings';
import { setup } from './behavior';
import { data } from './data';

const page = `<main class="pm-centered-page" style="--pm-container: 34rem">
  <a href="/" class="pm-brand pm-justify-center"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
  <div class="pm-stack pm-items-center pm-text-center" data-ref="problem">
    <pm-badge tone="danger" size="lg">Error 500</pm-badge>
    <h1 class="pm-text-4xl pm-heading">Something went wrong on our side</h1>
    <p class="pm-lead">We have been told and are working on it. Your work is saved.</p>
    <div class="pm-cluster pm-justify-center">
      <pm-button icon-start="rotate-ccw" data-action="retry" data-ref="retry">Try again</pm-button>
      <pm-button variant="outline" tone="neutral" href="/status" icon-start="activity">Status page</pm-button>
    </div>
    <p class="pm-text-sm pm-muted"><span role="status" data-ref="note"></span> <span data-ref="next"></span></p>
    <pm-switch label="Try again automatically" checked data-ref="auto"></pm-switch>
  </div>
  <pm-result status="success" heading="We are back" heading-level="1" description="Everything is working again. Thank you for waiting." data-ref="back" hidden>
    <pm-button href="/dashboard" icon-end="arrow-right">Continue</pm-button>
  </pm-result>
  <pm-card heading="Right now" data-ref="services">
    <ul class="pm-stack pm-gap-2" role="list">
      <template each="services" as="service">
        <li class="pm-cluster pm-justify-between"><span>{{service.name}}</span><pm-status tone="{{service.tone}}">{{service.state}}</pm-status></li>
      </template>
    </ul>
  </pm-card>
  <pm-accordion>
    <pm-accordion-item heading="Details for support">
      <div class="pm-stack">
        <div class="pm-cluster"><span class="pm-muted">Reference</span><code data-ref="reference">{{reference}}</code><pm-copy-button size="sm" value="{{reference}}" label="Copy the reference"></pm-copy-button></div>
        <pm-description-list divided label="Details">
          <template each="details" as="detail">
            <pm-description-item label="{{detail.label}}">{{detail.value}}</pm-description-item>
          </template>
        </pm-description-list>
        <p class="pm-text-sm pm-muted">Send the reference to <a href="mailto:help@lumen.example">help@lumen.example</a> if this keeps happening.</p>
      </div>
    </pm-accordion-item>
  </pm-accordion>
</main>
${displayCorner}`;

export const serverError = definePattern({
  id: 'server-error',
  title: 'Server error (500)',
  category: 'Marketing',
  tags: ['error', '500', 'retry', 'status'],
  description: 'A 500 page that keeps trying: retry by hand or automatically with a countdown, the state of each service, a reference to copy, and the way back.',
  source: page,
  data,
  behavior: setup,
});
