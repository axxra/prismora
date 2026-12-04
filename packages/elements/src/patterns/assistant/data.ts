/**
 * Sample content of the assistant page. Replace `ask` with a request to your model (stream its words into
 * `onWord`): the page and `behavior.ts` read nothing else. Give the model `uiPrompt()` from
 * `@prismora/elements/ai` as its system prompt, and its answers come with components like the ones below.
 */

export const suggestions = [
  { icon: 'bar-chart', label: 'Summarise last week', prompt: 'Summarise last week’s sales and tell me what changed.' },
  { icon: 'globe', label: 'Growth by country', prompt: 'Which countries drove the growth?' },
  { icon: 'package', label: 'Top products', prompt: 'Show the top products this month.' },
  { icon: 'mail', label: 'Draft an email', prompt: 'Draft a summary email for the team.' },
];

/** A block of components in an answer: JSON in a fenced block of the language `ui` (see the "AI responses" guide). */
const ui = (component: unknown) => `\`\`\`ui\n${JSON.stringify(component)}\n\`\`\``;
const more = (...items: string[]) => ui({ type: 'suggestions', items });

/**
 * The first entry with a word that is in the question answers it. Each answer is what a model writes when it was
 * given `uiPrompt()` from `@prismora/elements/ai`: Markdown, with components where they are clearer than prose.
 */
const answers: { match: string[]; text: string }[] = [
  { match: ['email', 'draft', 'write'], text: [
    'Here is a draft you can send as it is.',
    '> **Subject:** Sales last week\n>\n> Hi team,\n>\n> sales were **$48,210** last week, up 12%. Germany and Brazil drove the growth, and the Business plan was 61% of revenue. Refunds were 1.9%, slightly up.\n>\n> Thanks, Maya',
    more('Make it shorter', 'Show the top products this month.'),
  ].join('\n\n') },
  { match: ['summar', 'last week', 'changed'], text: [
    'Sales were **$48,210** last week, up 12% on the week before.',
    ui({ type: 'grid', children: [
      { type: 'stat', label: 'Revenue', value: '$48,210', delta: '+12%', trend: 'up' },
      { type: 'stat', label: 'Orders', value: '1,284', delta: '+8%', trend: 'up' },
      { type: 'stat', label: 'Refunds', value: '1.9%', delta: '+0.2%', trend: 'down' },
    ] }),
    '- Orders rose from 1,188 to 1,284, mostly from search traffic.\n- The **Business** plan made up 61% of revenue.\n- Refunds were slightly up, at 1.9%.',
    more('Which countries drove the growth?', 'Show the top products this month.'),
  ].join('\n\n') },
  { match: ['countr', 'growth', 'where'], text: [
    'Most of the growth came from Germany and Brazil.',
    ui({ type: 'chart', kind: 'bar', label: 'Added revenue by country, last week', labels: ['Germany', 'Brazil', 'France', 'Japan', 'United Kingdom'], values: [2140, 1310, 620, 410, 35], valuePrefix: '$', height: 220 }),
    '- **Germany** added $2,140 after the localised checkout went live.\n- **Brazil** added $1,310, almost all of it from new customers.\n- The **United Kingdom** was flat.',
    more('Summarise last week’s sales and tell me what changed.', 'Draft a summary email for the team.'),
  ].join('\n\n') },
  { match: ['product', 'top', 'best'], text: [
    'The top three products this month. The backpack alone is 34% of revenue.',
    ui({ type: 'table', label: 'Top products this month', columns: [
      { key: 'product', label: 'Product' }, { key: 'sold', label: 'Sold', type: 'number', align: 'end' }, { key: 'share', label: 'Share of revenue', type: 'percent', align: 'end' },
    ], rows: [
      { product: 'Field backpack', sold: 412, share: 0.34 }, { product: 'Travel pouch set', sold: 388, share: 0.21 }, { product: 'Leather luggage tag', sold: 251, share: 0.09 },
    ] }),
    more('Which countries drove the growth?', 'Draft a summary email for the team.'),
  ].join('\n\n') },
];
const fallback = `I can answer questions about your sales, orders, customers and products.\n\n${more('Summarise last week’s sales and tell me what changed.', 'Show the top products this month.', 'Which countries drove the growth?')}`;

/** The answer of the demo for a question, and a different wording when asked again. */
export function answerFor(prompt: string, again = false): string {
  const q = prompt.toLowerCase();
  const text = answers.find((a) => a.match.some((word) => q.includes(word)))?.text ?? fallback;
  return again ? `Looking at it again: ${text}` : text;
}

/**
 * The demo's "model": the words of the answer arrive one after the other. It returns a function that stops it.
 * `onWord` gets the text so far; `onEnd` is called when it is complete or stopped.
 */
export function ask(prompt: string, onWord: (text: string) => void, onEnd: (text: string) => void, again = false): () => void {
  const words = answerFor(prompt, again).split(' ');
  let i = 0;
  let text = '';
  const timer = setInterval(() => {
    text += (i ? ' ' : '') + words[i++];
    onWord(text);
    if (i >= words.length) { clearInterval(timer); onEnd(text); }
  }, 35);
  return () => { clearInterval(timer); onEnd(text); };
}

const first = suggestions[0]!.prompt;

export const data = {
  suggestions,
  /** The conversation at the start: a question, and its answer (Markdown with components, as a model writes it). */
  first: { question: first, answer: answerFor(first) },
};
export type AssistantData = typeof data;
