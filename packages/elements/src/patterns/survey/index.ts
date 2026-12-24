import { definePattern } from '../types';
import { displayCorner } from '../display-settings';
import { setup } from './behavior';
import { data } from './data';

const page = `<main class="pm-centered-page" style="--pm-container: 40rem">
  <a href="/" class="pm-brand pm-justify-center"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
  <div class="pm-stack" data-ref="flow">
    <div class="pm-stack pm-gap-2 pm-text-center">
      <h1 class="pm-text-3xl pm-heading">Two minutes to make Lumen better</h1>
      <p class="pm-muted">Six questions. Your answers go to the product team, not to sales.</p>
    </div>
    <pm-progress label="Answered" value="0" max="{{required}}" size="sm" hide-label data-ref="progress"></pm-progress>
    <p class="pm-text-sm pm-muted pm-text-center" data-ref="progress-text">{{progressText}}</p>
    <form class="pm-stack pm-gap-4" method="post" novalidate data-ref="form">
      <pm-card>
        <div class="pm-stack">
          <p class="pm-text-sm pm-weight-medium" aria-hidden="true">1. How likely are you to recommend Lumen to a colleague? <span class="pm-text-danger">*</span></p>
          <pm-toggle-group label="1. How likely are you to recommend Lumen to a colleague?" name="score" required data-ref="score">
            <template each="scores" as="score">
              <pm-toggle value="{{score.value}}">{{score.value}}</pm-toggle>
            </template>
          </pm-toggle-group>
          <div class="pm-cluster pm-justify-between pm-text-xs pm-muted"><span>0: not at all</span><span>10: certainly</span></div>
          <pm-textarea label="What is the main reason for your score?" name="reason" rows="3" maxlength="600" show-count data-ref="reason" hidden></pm-textarea>
        </div>
      </pm-card>
      <pm-card>
        <pm-radio-group label="2. How often do you use Lumen?" name="frequency" required data-ref="frequency">
          <template each="frequencies" as="option">
            <pm-radio value="{{option.value}}">{{option.label}}</pm-radio>
          </template>
        </pm-radio-group>
      </pm-card>
      <pm-card>
        <pm-checkbox-group label="3. Which parts do you use?" hint="Choose all that apply." name="parts" required data-ref="parts">
          <template each="parts" as="option">
            <pm-choice value="{{option.value}}">{{option.label}}</pm-choice>
          </template>
        </pm-checkbox-group>
      </pm-card>
      <pm-card>
        <div class="pm-stack" data-ref="ratings">
          <h2 class="pm-text-sm pm-weight-medium">4. How do you rate these? <span class="pm-text-danger" aria-hidden="true">*</span></h2>
          <template each="aspects" as="aspect">
            <div class="pm-cluster">
              <span class="pm-grow">{{aspect.label}}</span>
              <pm-rating label="{{aspect.label}}" name="{{aspect.id}}" data-aspect="{{aspect.id}}"></pm-rating>
            </div>
          </template>
          <p class="pm-text-sm pm-text-danger" role="alert" data-ref="ratings-error" hidden>Rate all three.</p>
        </div>
      </pm-card>
      <pm-card>
        <div class="pm-stack">
          <pm-switch label="5. You may contact me about my answers" name="contact" data-ref="contact"></pm-switch>
          <pm-input label="Email" type="email" name="email" autocomplete="email" icon-start="mail" data-ref="email" hidden></pm-input>
          <pm-textarea label="6. Anything else? (optional)" name="more" rows="3" maxlength="600" show-count data-ref="more"></pm-textarea>
        </div>
      </pm-card>
      <pm-alert live tone="danger" heading="Your answers were not sent" data-ref="failed" hidden>They are still here. Check your connection and try again.</pm-alert>
      <div class="pm-cluster pm-justify-between">
        <pm-button size="lg" variant="ghost" tone="neutral" data-action="clear">Clear my answers</pm-button>
        <pm-button type="submit" size="lg" icon-end="send" data-ref="submit">Send my answers</pm-button>
      </div>
    </form>
  </div>
  <pm-result status="success" heading="Thank you" heading-level="1" data-ref="done" hidden>
    <pm-button variant="outline" tone="neutral" data-action="edit">Change my answers</pm-button>
    <pm-button href="/" variant="ghost" tone="neutral">Back to Lumen</pm-button>
  </pm-result>
</main>
${displayCorner}`;

export const survey = definePattern({
  id: 'survey',
  title: 'Feedback survey',
  category: 'Flows',
  tags: ['survey', 'form', 'validation', 'rating', 'progress'],
  description: 'A survey with a score from 0 to 10, a follow-up that depends on it, choices and ratings, progress as you answer, and a checked send.',
  source: page,
  data,
  behavior: setup,
});
