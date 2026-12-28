import type { PmAiResponseEvents } from '@prismora/elements/ai-response'
import { onCleanup } from 'fyrqo'
import { attach, each, state, watch, onMount, refTo } from '#lib/reactive.ts'
import { scrollable } from '#lib/scrollable.ts'
import { prefersReducedMotion } from '@prismora/elements/utils/dom'

interface Sample { label: string; question: string; answer: string }

/** A block of components, as a model writes it. */
const ui = (component: unknown) => `\`\`\`ui\n${JSON.stringify(component, null, 1).replace(/\n\s*/g, ' ').replace(/([[{]) | ([\]}])/g, '$1$2')}\n\`\`\``;

const SAMPLES = {
  sales: {
    label: 'Sales summary',
    question: 'How did sales go last week?',
    answer: [
      'Sales were **$48,210** last week, up 12% on the week before.',
      ui({ type: 'grid', children: [
        { type: 'stat', label: 'Revenue', value: '$48,210', delta: '+12%', trend: 'up' },
        { type: 'stat', label: 'Orders', value: '1,284', delta: '+8%', trend: 'up' },
        { type: 'stat', label: 'Refunds', value: '1.9%', delta: '+0.2%', trend: 'down' },
      ] }),
      'Most of the growth came from two countries:',
      ui({ type: 'chart', kind: 'bar', label: 'Added revenue by country', labels: ['Germany', 'Brazil', 'France', 'Japan'], values: [2140, 1310, 620, 410], valuePrefix: '$', height: 200 }),
      ui({ type: 'table', label: 'Top products', columns: [
        { key: 'product', label: 'Product' }, { key: 'sold', label: 'Sold', type: 'number', align: 'end' }, { key: 'status', label: 'Stock', type: 'badge', tones: { Low: 'warning', OK: 'success' } },
      ], rows: [{ product: 'Field backpack', sold: 412, status: 'Low' }, { product: 'Travel pouch set', sold: 388, status: 'OK' }, { product: 'Leather luggage tag', sold: 251, status: 'OK' }] }),
      ui({ type: 'suggestions', items: ['Compare the plans', 'Book a demo'] }),
    ].join('\n\n'),
  },
  plans: {
    label: 'Compare the plans',
    question: 'Which plan should a team of eight take?',
    answer: [
      'For eight people the **Team** plan is the better fit: the Starter plan stops at five seats.',
      ui({ type: 'grid', min: 'lg', children: [
        { type: 'card', heading: 'Starter', description: '$12 per month', children: [
          { type: 'details', layout: 'vertical', items: [{ label: 'Seats', value: 'Up to 5' }, { label: 'History', value: '90 days' }] },
        ] },
        { type: 'card', heading: 'Team', description: '$49 per month', children: [
          { type: 'badge', text: 'Fits your team', tone: 'success' },
          { type: 'details', layout: 'vertical', items: [{ label: 'Seats', value: 'Up to 25' }, { label: 'History', value: 'Unlimited' }] },
          { type: 'button', label: 'Choose Team', action: 'choose_plan', params: { plan: 'team' } },
        ] },
      ] }),
      '> [!TIP]\n> Paying yearly takes two months off either plan.',
      ui({ type: 'suggestions', items: ['Book a demo', 'Sales summary'] }),
    ].join('\n\n'),
  },
  demo: {
    label: 'Book a demo',
    question: 'I would like a demo.',
    answer: [
      'Gladly. A demo takes 30 minutes; three steps and you are booked.',
      ui({ type: 'steps', label: 'Booking a demo', current: 0, items: [{ label: 'Your details' }, { label: 'Confirmation' }, { label: 'The call' }] }),
      ui({ type: 'form', action: 'book_demo', submit: 'Book the demo', children: [
        { type: 'input', name: 'name', label: 'Your name', required: true },
        { type: 'choice', name: 'time', label: 'Time of day', value: 'morning', options: [{ value: 'morning', label: 'Morning' }, { value: 'afternoon', label: 'Afternoon' }] },
        { type: 'slider', name: 'people', label: 'People joining', min: 1, max: 12, value: 3 },
        { type: 'checkbox', name: 'recording', label: 'Send me the recording' },
      ] }),
    ].join('\n\n'),
  },
} satisfies Record<string, Sample>;
const booked = (values: Record<string, unknown>) => [
  `Booked, ${String(values['name'] ?? 'thank you')}.`,
  ui({ type: 'result', status: 'success', heading: 'Your demo is booked', description: `We will call in the ${String(values['time'] ?? 'morning')}, for ${String(values['people'] ?? 1)} of you.` }),
  ui({ type: 'suggestions', items: ['Sales summary', 'Compare the plans'] }),
].join('\n\n');

/** The demo of /docs/ai-responses: an answer as the model writes it, and as the reader sees it. */
export function AiDemo() {
  'use island';

  const answer = state<HTMLElementTagNameMap['pm-ai-response'] | undefined>();
  const source = state(SAMPLES.sales.answer);
  const question = state(SAMPLES.sales.question);
  const streaming = state(false);
  const last = state('');
  let timer: ReturnType<typeof setInterval> | undefined;

  // Properties, not attributes: they are also right when the element is defined after this page is drawn.
  watch(() => { if (answer.value) Object.assign(answer.value, { value: source.value, streaming: streaming.value }); });

  /** The demo's "model": the text arrives a few characters at a time, as it does from a real one. */
  function stream(text: string, asked: string) {
    clearInterval(timer);
    question.value = asked;
    if (prefersReducedMotion()) { source.value = text; streaming.value = false; return; }
    source.value = '';
    streaming.value = true;
    let at = 0;
    timer = setInterval(() => {
      at += 4;
      source.value = text.slice(0, at);
      if (at >= text.length) { clearInterval(timer); streaming.value = false; }
    }, 14);
  }
  const play = ({ answer, question }: Sample) => stream(answer, question);

  function onAction({ detail }: CustomEvent<PmAiResponseEvents['pm-action']>) {
    last.value = JSON.stringify(detail);
    if (detail.action === 'book_demo') return stream(booked(detail.values ?? {}), detail.text.split('\n')[0] ?? '');
    if (detail.action === 'choose_plan') return stream(`The **Team** plan it is.\n\n${ui({ type: 'result', status: 'success', heading: 'Plan changed to Team', description: 'Your next invoice is $49.' })}`, detail.text);
    const sample = Object.values(SAMPLES).find((s) => s.label === detail.text);
    if (sample) play(sample);
  }
  onMount(() => { answer.value?.addEventListener('pm-action', onAction); });
  onCleanup(() => clearInterval(timer));

  return (
    <div class="site-demo-box ai-demo s-ai-responses-page"><div class="pm-cluster pm-gap-2" role="group" aria-label="Example questions">{each(Object.values(SAMPLES), (sample) => (<><button class="pm-button" data-variant="outline" data-size="sm" onClick={() => play(sample)}>{sample.label}</button></>))}</div>
<div class="ai-cols"><section aria-label="What the model writes"><h2 class="pm-eyebrow ai-label" id="what-the-model-writes">What the model writes</h2>
<pre class="ai-source" role="region" aria-label="The model's answer as text" ref={attach(scrollable)}>{source.value}</pre></section>
<section aria-label="What the reader sees"><h2 class="pm-eyebrow ai-label" id="what-the-reader-sees">What the reader sees</h2>
{/* A card holding the conversation: the question is Prismora's chat message (sent), the answer pm-ai-response. */}
<div class="pm-card ai-answer"><div class="pm-message ai-question" data-from="me"><p class="pm-message-bubble">{question.value}</p></div>
<pm-ai-response heading-level="3" ref={refTo(answer, 'pm-ai-response')}></pm-ai-response></div></section></div>
<p class="ai-event" aria-live="polite">{(last.value) ? (<><code>pm-action</code>{' '}{last.value}</>) : (<>Use a button, a suggestion or the form in an answer: the event it fires shows here.</>)}</p></div>
  )
}
