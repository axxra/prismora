import { siteFooter, siteHeader } from '../site';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-shell">
${siteHeader()}
<main class="pm-site-section" data-space="sm">
  <div class="pm-site-intro">
    <span class="pm-eyebrow">Contact</span>
    <h1>Talk to a person</h1>
    <p class="pm-lead">Tell us what you need. Your message goes to the team that can answer it.</p>
  </div>
  <div class="pm-split" data-side="end" style="--pm-side: 22rem; --pm-gap: var(--pm-space-8)">
    <pm-card>
      <form class="pm-stack" method="post" novalidate data-ref="form">
        <div class="pm-field-row">
          <pm-input label="Your name" name="name" autocomplete="name" required data-ref="name"></pm-input>
          <pm-input label="Work email" type="email" name="email" autocomplete="email" icon-start="mail" required data-ref="email"></pm-input>
        </div>
        <pm-select label="What is it about?" name="topic" options="{{topics}}" value="{{topic}}" data-ref="topic"></pm-select>
        <pm-alert tone="info" icon="clock"><span data-ref="answer">{{answer}}</span></pm-alert>
        <pm-input label="Invoice number" name="invoice" placeholder="INV-4861" hint="It is at the top of the invoice." data-ref="invoice" hidden></pm-input>
        <pm-textarea label="Message" name="message" rows="6" maxlength="2000" show-count required hint="The more detail, the faster we can help." data-ref="message"></pm-textarea>
        <pm-checkbox name="copy" label="Send me a copy of this message" data-ref="copy"></pm-checkbox>
        <pm-alert live tone="danger" heading="Your message was not sent" data-ref="failed" hidden>Nothing you typed is lost. Check your connection and try again.</pm-alert>
        <div class="pm-cluster pm-justify-between">
          <span class="pm-text-xs pm-muted">We use your details only to answer you. <a href="/privacy">Privacy policy</a></span>
          <pm-button type="submit" size="lg" icon-end="send" data-ref="submit">Send message</pm-button>
        </div>
      </form>
      <pm-result status="success" heading="Your message is on its way" heading-level="2" data-ref="done" hidden>
        <pm-button variant="outline" tone="neutral" data-action="again">Send another message</pm-button>
        <pm-button href="/help" variant="ghost" tone="neutral">Browse the help centre</pm-button>
      </pm-result>
    </pm-card>
    <aside class="pm-stack" aria-label="Other ways to reach us">
      <pm-list bordered divided label="Other ways to reach us">
        <template each="channels" as="channel">
          <pm-list-item icon-start="{{channel.icon}}" heading="{{channel.title}}" description="{{channel.text}}"><span class="pm-text-xs pm-muted">{{channel.note}}</span></pm-list-item>
        </template>
      </pm-list>
      <pm-card size="sm">
        <div class="pm-cluster"><pm-status tone="success" pulse>All systems are working</pm-status><span class="pm-spacer"></span><a class="pm-text-sm" href="/status">Status page</a></div>
      </pm-card>
    </aside>
  </div>
</main>
${siteFooter}
</div>`;

export const contact = definePattern({
  id: 'contact',
  title: 'Contact',
  category: 'Marketing',
  tags: ['contact', 'form', 'validation', 'support'],
  description: 'A contact form that is checked, shows who answers and how fast for each topic, asks for an invoice number when needed, and confirms with a reference.',
  source: page,
  data,
  behavior: setup,
});
