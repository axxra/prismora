/**
 * Sample content of the assistant page. Replace `ask` with a request to your model (stream its words into
 * `onWord`): the page and `behavior.ts` read nothing else.
 */

export const suggestions = [
  { icon: 'bar-chart', label: 'Summarise last week', prompt: 'Summarise last week’s sales and tell me what changed.' },
  { icon: 'globe', label: 'Growth by country', prompt: 'Which countries drove the growth?' },
  { icon: 'package', label: 'Top products', prompt: 'Show the top products this month.' },
  { icon: 'mail', label: 'Draft an email', prompt: 'Draft a summary email for the team.' },
];

/** The first entry with a word that is in the question answers it. */
const answers: { match: string[]; text: string }[] = [
  { match: ['email', 'draft', 'write'], text: 'Here is a draft. Subject: Sales last week. Hi team, sales were $48,210 last week, up 12%. Germany and Brazil drove the growth, and the Business plan was 61% of revenue. Refunds were 1.8%, a little higher than usual, so I am looking into the reasons. More on Friday.' },
  { match: ['summar', 'last week', 'changed'], text: 'Sales were $48,210 last week, up 12% on the week before. Orders rose from 1,188 to 1,284, mostly from search traffic. The Business plan made up 61% of revenue. Refunds were slightly higher, at 1.8%.' },
  { match: ['countr', 'growth', 'where'], text: 'Most of the growth came from Germany and Brazil. Germany added $2,140 after the localised checkout went live. Brazil added $1,310, almost all of it from new customers. The United Kingdom was flat.' },
  { match: ['product', 'top', 'best'], text: 'The top three products this month are the Field backpack (412 sold), the Travel pouch set (388 sold) and the Leather luggage tag (251 sold). The backpack alone is 34% of revenue.' },
];
const fallback = 'I can answer questions about your sales, orders, customers and products. Try asking for a summary of last week, the top products, or the growth by country.';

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
  /** The conversation at the start. */
  history: [
    { from: 'me' as const, name: 'You', variant: 'bubble' as const, text: first },
    { from: 'them' as const, name: 'Assistant', variant: 'plain' as const, text: answerFor(first) },
  ],
};
export type AssistantData = typeof data;
