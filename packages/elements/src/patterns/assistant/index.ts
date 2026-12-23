import { shell } from '../shell';
import { definePattern } from '../types';
import { setup } from './behavior';
import { data } from './data';

const page = `<div class="pm-pane" data-width="prose" data-state="ready" data-ref="region">
  <div class="pm-cluster">
    <h1 class="pm-page-title">Assistant</h1>
    <pm-badge tone="accent">Beta</pm-badge>
    <span class="pm-spacer"></span>
    <pm-button size="sm" variant="outline" tone="neutral" icon-start="plus" data-action="new">New chat</pm-button>
  </div>
  <div class="pm-pane-body pm-stack pm-justify-center" data-show="empty">
    <div class="pm-stack pm-gap-2 pm-text-center">
      <h2 class="pm-text-2xl pm-heading">What do you want to know?</h2>
      <p class="pm-muted">Ask about your sales, orders, customers and products.</p>
    </div>
    <pm-list bordered divided label="Suggestions" data-ref="ideas">
      <template each="suggestions" as="s">
        <pm-list-item interactive value="{{s.prompt}}" icon-start="{{s.icon}}" heading="{{s.label}}" description="{{s.prompt}}"></pm-list-item>
      </template>
    </pm-list>
  </div>
  <pm-chat class="pm-pane-body" data-show="ready" label="Conversation with the assistant" data-ref="thread">
    <pm-chat-message from="me" name="You">{{first.question}}</pm-chat-message>
    <pm-chat-message from="them" name="Assistant" variant="plain" data-ref="first"><pm-ai-response value="{{first.answer}}"></pm-ai-response></pm-chat-message>
  </pm-chat>
  <pm-alert live tone="danger" heading="No answer came" data-ref="failed" hidden>Check your connection and try again.<pm-button slot="actions" size="sm" variant="outline" tone="neutral" data-action="retry">Try again</pm-button></pm-alert>
  <pm-composer label="Ask the assistant" placeholder="Ask about your data" maxlength="2000" data-ref="composer">
    <div slot="top" class="pm-cluster pm-gap-2" data-show="ready" data-ref="chips">
      <template each="suggestions" as="s">
        <pm-button size="xs" variant="soft" tone="neutral" data-action="suggest" data-prompt="{{s.prompt}}">{{s.label}}</pm-button>
      </template>
    </div>
  </pm-composer>
  <p class="pm-text-xs pm-muted pm-text-center">Answers can be wrong. Check important numbers against your reports.</p>
</div>`;

export const assistant = definePattern({
  id: 'assistant',
  title: 'AI assistant',
  category: 'Application',
  app: true,
  tags: ['ai', 'chat', 'streaming', 'prompt', 'generative ui'],
  description: 'An AI chat: answers stream as Markdown with components (stats, a chart, a table, follow-up questions) and can be stopped, copied, rated and asked again.',
  states: ['empty'],
  source: shell('assistant', page),
  data,
  behavior: setup,
});
