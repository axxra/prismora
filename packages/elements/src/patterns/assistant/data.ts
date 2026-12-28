/**
 * Sample content of the assistant page. Replace `ask` with a request to your model (stream its words into
 * `onWord`): the page and `behavior.ts` read nothing else. Give the model `uiPrompt()` from
 * `@prismora/elements/ai` as its system prompt, and its answers come with components like the ones below.
 */
import { sleep } from '../../utils/timing';

const summarise = { icon: 'bar-chart', label: 'Summarise the month', prompt: 'Summarise this month’s sales and tell me what changed.' };
export const suggestions = [
  summarise,
  { icon: 'globe', label: 'Growth by country', prompt: 'Which countries drove the growth?' },
  { icon: 'package', label: 'Top products', prompt: 'Show the top products this month.' },
  { icon: 'mail', label: 'Draft an email', prompt: 'Draft a summary email for the team.' },
];

/** A block of components in an answer: JSON in a fenced block of the language `ui` (see the "AI responses" guide). */
const ui = (component: unknown) => `\`\`\`ui\n${JSON.stringify(component)}\n\`\`\``;
const more = (...items: string[]) => ui({ type: 'suggestions', items });

/**
 * The first entry with a word that is in the question answers it. Each answer is what a model writes when it was
 * given `uiPrompt()` from `@prismora/elements/ai`: Markdown, with components where they are clearer than prose. The
 * numbers are those of the overview's last 30 days.
 */
const answers: { match: string[]; text: string }[] = [
  { match: ['email', 'draft', 'write'], text: [
    'Here is a draft you can send as it is.',
    '> **Subject:** Sales of the last 30 days\n>\n> Hi team,\n>\n> we sold for **$48,210** in the last 30 days, 12.4% more than in the 30 days before. Germany and Brazil drove the growth, and the app grew the most. We refunded 1.8% of the orders, slightly more than before.\n>\n> Thanks, Ada',
    more('Make it shorter', 'Show the top products this month.'),
  ].join('\n\n') },
  { match: ['summar', 'changed'], text: [
    'Sales were **$48,210** in the last 30 days, up 12.4% on the 30 days before.',
    ui({ type: 'card', children: [{ type: 'row', align: 'between', gap: 'lg', children: [
      { type: 'stat', label: 'Revenue', value: '$48,210', delta: '+12.4%', trend: 'up' },
      { type: 'stat', label: 'Orders', value: '1,284', delta: '+8.1%', trend: 'up' },
      { type: 'stat', label: 'Refund rate', value: '1.8%', delta: '+0.3 pt', trend: 'neutral' },
    ] }] }),
    '- Orders rose from 1,188 to 1,284, mostly from search traffic.\n- The **web store** made half of the revenue, and the app grew the most.\n- Refunds were slightly up, at 1.8% of the orders.',
    more('Which countries drove the growth?', 'Show the top products this month.'),
  ].join('\n\n') },
  { match: ['countr', 'growth', 'where'], text: [
    'Most of the growth came from Germany and Brazil.',
    ui({ type: 'chart', kind: 'bar', label: 'Added revenue by country, last 30 days', labels: ['Germany', 'Brazil', 'France', 'Japan', 'United Kingdom'], values: [2140, 1310, 620, 410, 35], valuePrefix: '$', height: 220 }),
    '- **Germany** added $2,140 after the localised checkout went live.\n- **Brazil** added $1,310, almost all of it from new customers.\n- The **United Kingdom** was flat.',
    more('Summarise this month’s sales and tell me what changed.', 'Draft a summary email for the team.'),
  ].join('\n\n') },
  { match: ['product', 'top', 'best'], text: [
    'The top three products of the last 30 days. The desk lamp alone is 26% of the revenue.',
    ui({ type: 'table', label: 'Top products, last 30 days', columns: [
      { key: 'product', label: 'Product' }, { key: 'sold', label: 'Sold', type: 'number', align: 'end' }, { key: 'share', label: 'Share of revenue', type: 'percent', align: 'end' },
    ], rows: [
      { product: 'Aurora desk lamp', sold: 312, share: 0.26 }, { product: 'Walnut monitor stand', sold: 104, share: 0.19 }, { product: 'Field notebook, 3 pack', sold: 498, share: 0.17 },
    ] }),
    more('Which countries drove the growth?', 'Draft a summary email for the team.'),
  ].join('\n\n') },
];
const fallback = `I can answer questions about your sales, orders, customers and products.\n\n${more('Summarise this month’s sales and tell me what changed.', 'Show the top products this month.', 'Which countries drove the growth?')}`;

/** The answer of the demo for a question, and a different wording when asked again. */
export function answerFor(prompt: string, again = false): string {
  const q = prompt.toLowerCase();
  const text = answers.find((a) => a.match.some((word) => q.includes(word)))?.text ?? fallback;
  return again ? `Looking at it again: ${text}` : text;
}

/**
 * The demo's "model": the words of the answer arrive one after the other, and `onWord` gets the text so far. In your
 * app pass `signal` on to `fetch`: "Stop" aborts it, and so does leaving the page. Throw when no answer comes: the page
 * says so and offers another try.
 */
export async function ask(prompt: string, onWord: (text: string) => void, signal: AbortSignal, again = false): Promise<void> {
  let text = '';
  for (const word of answerFor(prompt, again).split(' ')) {
    await sleep(35, signal);
    text += (text ? ' ' : '') + word;
    onWord(text);
  }
}

const first = summarise.prompt;

export const data = {
  suggestions,
  /** The conversation at the start: a question, and its answer (Markdown with components, as a model writes it). */
  first: { question: first, answer: answerFor(first) },
};
export type AssistantData = typeof data;
