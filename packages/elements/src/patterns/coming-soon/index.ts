import { definePattern } from '../types';
import { displayCorner } from '../display-settings';
import { setup } from './behavior';
import { data } from './data';

const page = `<main class="pm-centered-page" style="--pm-container: 40rem">
  <a href="/" class="pm-brand pm-justify-center"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
  <div class="pm-stack pm-items-center pm-text-center">
    <pm-badge tone="accent" size="lg" data-ref="badge">{{launchText}}</pm-badge>
    <h1 class="pm-text-4xl pm-heading">Lumen for your tablet is almost here</h1>
    <p class="pm-lead">Your roadmap, tasks and numbers side by side. Join the list and be the first to try it.</p>
  </div>
  <div class="pm-cluster pm-justify-center"><pm-countdown to="{{launch}}" label="Time until launch" data-ref="countdown"></pm-countdown></div>
  <pm-card>
    <form class="pm-stack" method="post" novalidate data-ref="form">
      <pm-input label="Email" type="email" name="email" autocomplete="email" icon-start="mail" required data-ref="email"></pm-input>
      <div class="pm-stack pm-gap-2">
        <span class="pm-text-sm pm-weight-medium" aria-hidden="true">Your tablet</span>
        <pm-segmented label="Your tablet" name="platform" value="{{platform}}" data-ref="platform">
          <template each="platforms" as="option">
            <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
          </template>
        </pm-segmented>
      </div>
      <pm-alert live tone="danger" heading="You are not on the list yet" data-ref="failed" hidden>Check your connection and try again.</pm-alert>
      <pm-button type="submit" size="lg" icon-end="arrow-right" data-ref="submit">Join the list</pm-button>
      <p class="pm-text-xs pm-muted pm-text-center" data-ref="waiting">{{waiting}}</p>
    </form>
    <pm-result status="success" heading="You are on the list" heading-level="2" data-ref="done" hidden>
      <pm-copy-button variant="outline" show-label label="Copy your invite link" data-ref="invite"></pm-copy-button>
      <pm-button variant="ghost" tone="neutral" data-action="again">Add another address</pm-button>
    </pm-result>
  </pm-card>
  <div class="pm-grid" data-min="sm">
    <template each="points" as="point">
      <div class="pm-feature">
        <span class="pm-feature-icon"><pm-icon name="{{point.icon}}"></pm-icon></span>
        <h2 class="pm-text-md pm-weight-semibold">{{point.title}}</h2>
        <p>{{point.text}}</p>
      </div>
    </template>
  </div>
</main>
${displayCorner}`;

export const comingSoon = definePattern({
  id: 'coming-soon',
  title: 'Coming soon',
  category: 'Marketing',
  tags: ['launch', 'countdown', 'waitlist', 'form'],
  description: 'A launch page: a countdown, a checked waitlist form that refuses an address already on the list, your place in line and an invite link.',
  source: page,
  data,
  behavior: setup,
});
