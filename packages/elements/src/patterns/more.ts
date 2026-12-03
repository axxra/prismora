/** Templates built on the data, chat, form and page-helper components. */
import { shell } from './shell';
import type { Pattern } from './types';

export const survey: Pattern = {
  id: 'survey',
  title: 'Feedback survey',
  category: 'Flows',
  description: 'A short survey in one validated form: rating, choice cards, a checkbox group with a limit, a comment box and consent.',
  html: `<main class="pm-container pm-stack" style="--pm-gap: var(--pm-space-6); padding-block: var(--pm-space-10); max-inline-size: 40rem">
  <div class="pm-stack" style="--pm-gap: var(--pm-space-2)">
    <span class="pm-eyebrow">2 minutes</span>
    <h1 class="pm-text-3xl pm-heading">How are we doing?</h1>
    <p class="pm-muted">Your answers help us decide what to build next.</p>
  </div>
  <pm-steps current="0" label="Survey progress">
    <pm-step label="Your experience"></pm-step>
    <pm-step label="Review"></pm-step>
    <pm-step label="Done"></pm-step>
  </pm-steps>
  <pm-card>
    <pm-form>
      <form class="pm-stack" style="--pm-gap: var(--pm-space-6)">
        <pm-rating label="Overall, how satisfied are you?" name="rating" value="4" required></pm-rating>
        <pm-radio-group label="How often do you use the product?" name="frequency" variant="card" required>
          <pm-radio value="daily" description="Most working days">Daily</pm-radio>
          <pm-radio value="weekly" description="A few times a week">Weekly</pm-radio>
          <pm-radio value="rarely" description="Now and then">Rarely</pm-radio>
        </pm-radio-group>
        <pm-checkbox-group label="What matters most to you?" name="priorities" max="2" required hint="Choose up to two.">
          <pm-choice value="speed">Speed</pm-choice>
          <pm-choice value="design">Design</pm-choice>
          <pm-choice value="integrations">Integrations</pm-choice>
          <pm-choice value="support">Support</pm-choice>
          <pm-choice value="price">Price</pm-choice>
        </pm-checkbox-group>
        <pm-slider label="How likely are you to recommend us?" name="nps" min="0" max="10" value="8" show-value></pm-slider>
        <pm-textarea label="Anything else?" name="comment" rows="4" maxlength="500" show-count></pm-textarea>
        <pm-checkbox name="contact">You may contact me about my answers</pm-checkbox>
        <div class="pm-cluster" style="justify-content: space-between">
          <pm-button type="reset" variant="ghost" tone="neutral">Clear</pm-button>
          <pm-button type="submit" icon-end="arrow-right">Review answers</pm-button>
        </div>
      </form>
    </pm-form>
  </pm-card>
</main>`,
};
