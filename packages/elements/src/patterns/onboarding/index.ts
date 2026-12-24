import { definePattern } from '../types';
import { displayCorner } from '../display-settings';
import { setup } from './behavior';
import { data } from './data';

const page = `<main class="pm-centered-page" style="--pm-container: 40rem">
  <a href="/" class="pm-brand pm-justify-center"><pm-icon name="zap"></pm-icon><span class="pm-brand-name">Lumen</span></a>
  <h1 class="pm-visually-hidden">Set up your workspace</h1>
  <div class="pm-stack" data-ref="flow">
    <div class="pm-step-header">
      <span class="pm-step-count" data-ref="step-count">Step 1 of 4</span>
      <span class="pm-step-next" data-ref="step-next">Next: Team</span>
      <pm-progress label="Set-up progress" hide-label size="sm" value="1" max="4" data-ref="step-progress"></pm-progress>
    </div>
    <pm-steps label="Set-up steps" current="0" clickable data-ref="steps">
      <pm-step label="Workspace"></pm-step>
      <pm-step label="Team"></pm-step>
      <pm-step label="Preferences"></pm-step>
      <pm-step label="Review"></pm-step>
    </pm-steps>
    <pm-card>
      <form class="pm-stack" method="post" novalidate data-step="0">
        <div class="pm-stack pm-gap-1">
          <h2 class="pm-text-2xl pm-heading">Name your workspace</h2>
          <p class="pm-muted">It is where your team's projects live. You can change it later.</p>
        </div>
        <pm-input name="workspace" label="Workspace name" autocomplete="organization" placeholder="Analytical Engines" required data-ref="name"></pm-input>
        <pm-input name="slug" label="Address" autocomplete="off" required hint="Lower-case letters, digits and hyphens." data-ref="slug"><span slot="start" class="pm-muted">lumen.example/</span></pm-input>
        <div class="pm-stack pm-gap-2">
          <span class="pm-text-sm pm-weight-medium" aria-hidden="true">People in your team</span>
          <pm-segmented name="size" label="People in your team" full value="{{size}}" data-ref="size">
            <template each="sizes" as="option">
              <pm-segment value="{{option.value}}">{{option.label}}</pm-segment>
            </template>
          </pm-segmented>
        </div>
        <div class="pm-action-bar pm-justify-end"><pm-button type="submit" icon-end="arrow-right" data-ref="next-0">Continue</pm-button></div>
      </form>
      <form class="pm-stack" method="post" novalidate data-step="1" hidden>
        <div class="pm-stack pm-gap-1">
          <h2 class="pm-text-2xl pm-heading">Invite your team</h2>
          <p class="pm-muted">Up to {{maxInvites}} people now, more from the Team page later.</p>
        </div>
        <div class="pm-cluster pm-items-start">
          <pm-input class="pm-grow" name="invite" label="Email of a colleague" hide-label type="email" autocomplete="off" placeholder="colleague@company.com" icon-start="mail" data-ref="invite"></pm-input>
          <pm-select name="role" label="Role" hide-label options="{{roles}}" value="{{role}}" data-ref="role"></pm-select>
          <pm-button variant="outline" tone="neutral" icon-start="plus" data-action="add">Add</pm-button>
        </div>
        <pm-list bordered divided label="People to invite" data-ref="invites" hidden></pm-list>
        <p class="pm-text-sm pm-muted" data-ref="no-invites">Nobody yet. You can also do this later.</p>
        <div class="pm-action-bar pm-justify-between">
          <pm-button variant="ghost" tone="neutral" icon-start="arrow-left" data-action="back">Back</pm-button>
          <pm-button type="submit" icon-end="arrow-right" data-ref="next-1">Skip for now</pm-button>
        </div>
      </form>
      <form class="pm-stack" method="post" novalidate data-step="2" hidden>
        <div class="pm-stack pm-gap-1">
          <h2 class="pm-text-2xl pm-heading">Make it yours</h2>
          <p class="pm-muted">We set up the first screens for what you choose.</p>
        </div>
        <pm-checkbox-group name="use" label="What will you use Lumen for?" variant="card" value="{{use}}" data-ref="use">
          <template each="uses" as="option">
            <pm-choice value="{{option.value}}" description="{{option.description}}">{{option.label}}</pm-choice>
          </template>
        </pm-checkbox-group>
        <pm-radio-group name="theme" label="Appearance" value="{{theme}}" data-ref="theme">
          <template each="themes" as="option">
            <pm-radio value="{{option.value}}" description="{{option.description}}">{{option.label}}</pm-radio>
          </template>
        </pm-radio-group>
        <pm-switch name="summary" label="Send me a summary every Monday" checked data-ref="summary"></pm-switch>
        <div class="pm-action-bar pm-justify-between">
          <pm-button variant="ghost" tone="neutral" icon-start="arrow-left" data-action="back">Back</pm-button>
          <pm-button type="submit" icon-end="arrow-right">Continue</pm-button>
        </div>
      </form>
      <form class="pm-stack" method="post" novalidate data-step="3" hidden>
        <div class="pm-stack pm-gap-1">
          <h2 class="pm-text-2xl pm-heading">Check and create</h2>
          <p class="pm-muted">Open a step above to change something.</p>
        </div>
        <pm-description-list divided label="Your workspace">
          <pm-description-item label="Name"><span data-ref="sum-name"></span></pm-description-item>
          <pm-description-item label="Address"><span data-ref="sum-slug"></span></pm-description-item>
          <pm-description-item label="People"><span data-ref="sum-size"></span></pm-description-item>
          <pm-description-item label="Invitations"><span data-ref="sum-invites"></span></pm-description-item>
          <pm-description-item label="Used for"><span data-ref="sum-use"></span></pm-description-item>
          <pm-description-item label="Appearance"><span data-ref="sum-theme"></span></pm-description-item>
          <pm-description-item label="Monday summary"><span data-ref="sum-summary"></span></pm-description-item>
        </pm-description-list>
        <pm-alert live tone="danger" heading="The workspace was not created" data-ref="failed" hidden>Nothing you typed is lost. Check your connection and try again.</pm-alert>
        <div class="pm-action-bar pm-justify-between">
          <pm-button size="lg" variant="ghost" tone="neutral" icon-start="arrow-left" data-action="back">Back</pm-button>
          <pm-button type="submit" size="lg" icon-start="check" data-ref="create">Create workspace</pm-button>
        </div>
      </form>
    </pm-card>
  </div>
  <pm-result status="success" heading="Your workspace is ready" heading-level="2" data-ref="done" hidden>
    <pm-button href="/dashboard" icon-end="arrow-right">Open the workspace</pm-button>
  </pm-result>
</main>
${displayCorner}`;

export const onboarding = definePattern({
  id: 'onboarding',
  title: 'Onboarding wizard',
  category: 'Flows',
  tags: ['wizard', 'steps', 'form', 'validation', 'onboarding'],
  description: 'Set-up in four checked steps: a workspace name whose address is checked as you type, invitations, preferences, and a review before creating.',
  source: page,
  data,
  behavior: setup,
});
