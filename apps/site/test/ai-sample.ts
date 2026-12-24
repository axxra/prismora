/** The samples of the guide "AI responses" as the page prints them, and its server's half ready to run. */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { uiPrompt } from '@prismora/elements/ai';

const page = readFileSync(join(import.meta.dir, '../src/routes/docs/ai-responses/+page.tsx'), 'utf8');

/** A sample as the page shows it: the text of its template literal. */
export function sample(name: string): string {
  const [, text] = page.match(new RegExp(`const ${name} = (\`(?:[^\`\\\\]|\\\\.)*\`);`, 's')) ?? [];
  if (!text) throw new Error(`the page has no sample "${name}"`);
  return new Function(`return ${text}`)();
}
/** Runs a sample with stand-ins for what it imports and for the globals named in `given`. */
function run<T>(name: string, exported: string, given: Record<string, unknown>): T {
  const code = sample(name).replace(/^\s*import .*;.*$/gm, '').replace(/^(\s*)export /gm, '$1');
  const js = new Bun.Transpiler({ loader: 'ts' }).transformSync(`${code}\nreturnHere(${exported});`);
  let out: T | undefined;
  new Function(...Object.keys(given), 'returnHere', js)(...Object.values(given), (value: T) => { out = value; });
  return out!;
}

type Message = { role: string; content: unknown };
type Sent = { model: string; system: string; messages: Message[] };
const said = (text: string) => ({ type: 'content_block_delta', delta: { type: 'text_delta', text } });

/** The server's half, with a visitor, what was said before and what the model does. The Claude SDK is a stand-in that writes down what would have been sent. */
export function server({ visitor = 'ada' as string | null, may = true, events = [said('Twelve '), said('percent.')], stop = 'end_turn', wait = Promise.resolve(), breaks = false } = {}) {
  const sent: Sent[] = [], saved: Message[][] = [];
  let aborted = 0;
  class Anthropic {
    messages = {
      stream: (params: Sent) => {
        sent.push(params);
        return {
          async *[Symbol.asyncIterator]() {
            for (const event of events) { yield event; await wait; }
            if (breaks) throw new Error('Overloaded');
          },
          finalMessage: async () => ({ content: events.map((e) => ({ type: 'text', text: e.delta.text })), stop_reason: stop }),
          abort: () => { aborted++; },
        };
      },
    };
  }
  const POST = run<(request: Request) => Promise<Response>>('server', 'POST', {
    Anthropic, uiPrompt,
    signedIn: async () => visitor, mayAsk: async () => may,
    readConversation: async () => [{ role: 'user', content: 'Hello' }, { role: 'assistant', content: 'Hello!' }],
    saveConversation: async (_: string, messages: Message[]) => { saved.push(messages); },
  });
  const ask = (body: string) => POST(new Request('https://shop.example/api/chat', { method: 'POST', body }));
  return { ask, sent, saved, aborted: () => aborted };
}
