import { authPage } from '../auth';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-stack pm-gap-3">
  <pm-avatar-group label="Who invited you">
    <pm-avatar name="{{invite.workspace}}" shape="square"></pm-avatar>
    <pm-avatar name="{{invite.from}}"></pm-avatar>
  </pm-avatar-group>
  <h1 class="pm-text-3xl pm-heading">Join {{invite.workspace}} on Lumen</h1>
  <p class="pm-muted"><strong>{{invite.from}}</strong> invited you to work with the team.</p>
</div>
<div class="pm-stack" data-state="ready" data-ref="region">
  <div class="pm-stack pm-gap-5" data-show="ready" data-ref="invite">
    <figure class="pm-quote">
      <blockquote>“{{invite.message}}”</blockquote>
    </figure>
    <pm-description-list divided label="Invitation">
      <pm-description-item label="Workspace">{{invite.workspace}} · {{invite.members}}</pm-description-item>
      <pm-description-item label="Your role"><span class="pm-stack pm-gap-1"><pm-badge tone="accent">{{invite.role}}</pm-badge><span class="pm-text-sm pm-muted">{{invite.roleText}}</span></span></pm-description-item>
      <pm-description-item label="Sent to">{{invite.email}}</pm-description-item>
    </pm-description-list>
    <p class="pm-cluster pm-gap-1 pm-text-sm pm-muted"><pm-icon name="clock"></pm-icon>{{invite.expires}}</p>
    <form class="pm-stack" method="post" novalidate data-ref="form">
      <input type="email" name="email" autocomplete="username" value="{{invite.email}}" readonly hidden>
      <pm-segmented name="account" label="Account" value="new" data-ref="account">
        <pm-segment value="new">I am new to Lumen</pm-segment>
        <pm-segment value="signed-in">I have an account</pm-segment>
      </pm-segmented>
      <div class="pm-stack" data-ref="new">
        <pm-input name="name" label="Your name" autocomplete="name" required data-ref="name"></pm-input>
        <pm-input name="password" type="password" label="Choose a password" autocomplete="new-password" password-toggle strength minlength="12" hint="At least 12 characters. A sentence is easiest to remember." required data-ref="password"></pm-input>
      </div>
      <div class="pm-cluster" data-ref="signed-in" hidden>
        <pm-avatar name="{{me.name}}" size="sm"></pm-avatar>
        <span class="pm-stack pm-gap-0 pm-grow"><span>Signed in as <strong>{{me.name}}</strong></span><span class="pm-text-sm pm-muted">{{me.email}}</span></span>
        <pm-button variant="link" size="sm" href="/sign-in">Not you?</pm-button>
      </div>
      <pm-alert live tone="danger" heading="Your answer was not sent" data-ref="failed" hidden>Nothing you typed is lost. Check your connection and try again.</pm-alert>
      <pm-button type="submit" size="lg" icon-end="arrow-right" data-ref="accept">Accept and join</pm-button>
      <pm-button variant="ghost" tone="neutral" data-action="decline" data-ref="decline">Decline</pm-button>
    </form>
  </div>
  <div class="pm-stack" data-show="loading" role="status" aria-label="Checking the invitation">
    <pm-skeleton shape="circle" width="3rem" height="3rem"></pm-skeleton>
    <pm-skeleton shape="text" lines="3"></pm-skeleton>
    <pm-skeleton height="10rem"></pm-skeleton>
  </div>
  <pm-result data-show="error" status="warning" heading="This invitation has expired" heading-level="2" description="Invitations work for 7 days. Ask {{invite.from}} to send a new one." data-ref="expired">
    <pm-button data-action="ask" data-ref="ask">Ask for a new invitation</pm-button>
  </pm-result>
  <pm-result status="success" heading="Welcome to {{invite.workspace}}" heading-level="2" description="You joined as {{invite.role}}. {{invite.from}} has been told." data-ref="joined" hidden>
    <pm-button href="/dashboard" icon-end="arrow-right">Open the workspace</pm-button>
  </pm-result>
  <pm-result status="info" heading="Invitation declined" heading-level="2" description="{{invite.from}} has been told. The link no longer works." data-ref="declined" hidden>
    <pm-button variant="outline" tone="neutral" href="/">Go to the home page</pm-button>
  </pm-result>
</div>`;

export const invitation = definePattern({
  id: 'invitation',
  title: 'Accept an invitation',
  category: 'Account',
  tags: ['auth', 'invite', 'team', 'form', 'states'],
  description: 'Joining a workspace from an invitation: who sent it and the role, a new account or the signed-in one, decline with a check, and an expired link.',
  states: ['loading', 'error'],
  source: authPage(page),
  data,
  behavior: setup,
});
