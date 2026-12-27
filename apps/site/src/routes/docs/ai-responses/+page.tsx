import type { PmAiResponseEvents } from '@prismora/elements/ai-response'
import './AiResponsesPage.css'
import { onCleanup as onDestroy } from 'fyrqo'
import { attach, each, state, watch, onMount, refTo } from '#lib/reactive.ts'
import { scrollable } from '#lib/scrollable.ts'
import { prefersReducedMotion } from '@prismora/elements/utils/dom'
import { UI_CATALOG, UI_LIMITS, UI_TYPES, type UiComponent, uiPrompt } from '@prismora/elements/ai'
import { Code } from '#lib/components/Code.tsx'

interface Sample { label: string; question: string; answer: string }

export default function AiResponsesPage() {
  'use island';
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
    onDestroy(() => clearInterval(timer));

    const rows = UI_TYPES.map((type) => {
      const spec: UiComponent = UI_CATALOG[type];
      return { type, about: spec.about, props: Object.entries(spec.props).map(([name, field]) => `${name}${field.required ? '' : '?'}`), children: !!spec.children, within: spec.within };
    });
    const fullCharacters = uiPrompt().length;
    const compactCharacters = uiPrompt({ compact: true }).length;

    const server = `import Anthropic from '@anthropic-ai/sdk';
  import { uiPrompt } from '@prismora/elements/ai';
  // Your own code: who is signed in, how much one person may ask, and the conversation so far.
  import { mayAsk, readConversation, saveConversation, signedIn } from './visitors';

  const client = new Anthropic();
  // Your own instructions, then how to answer with components. Declare the actions your app handles;
  // without any, the model is told to use neither forms nor action buttons.
  const system = \`You are the assistant of Lumen, a shop analytics app.

  \${uiPrompt({ actions: [{ name: 'book_demo', about: 'Book a product demo', params: '{ name: string; time: string }' }] })}\`;

  // POST /api/chat with a question: the answer goes to the browser as it is written.
  export async function POST(request: Request) {
    const visitor = await signedIn(request);
    if (!visitor) return new Response('Sign in first.', { status: 401 });
    if (!(await mayAsk(visitor))) return new Response('Too many questions. Try again later.', { status: 429 });
    // One new text is all the browser may add. Who said what before is known here, not there: a message with the
    // role "system" sent by a stranger would rank above your own instructions.
    const question = (await request.text()).trim();
    if (!question || question.length > 4000) return new Response('Ask in 1 to 4,000 characters.', { status: 400 });
    const messages: Anthropic.MessageParam[] = [...(await readConversation(visitor)), { role: 'user', content: question }];

    const stream = client.messages.stream({
      model: 'claude-opus-5-6',
      max_tokens: 64000,
      cache_control: { type: 'ephemeral' },   // the prompt is the same in every request
      system,
      messages,
    });
    const encoder = new TextEncoder();
    const answer = new ReadableStream({
      async start(controller) {
        try {
          for await (const event of stream) {
            if (event.type === 'content_block_delta' && event.delta.type === 'text_delta') controller.enqueue(encoder.encode(event.delta.text));
          }
          const { content, stop_reason } = await stream.finalMessage();
          if (stop_reason === 'refusal') controller.enqueue(encoder.encode('\\n\\nSorry, I cannot help with that.'));
          else await saveConversation(visitor, [...messages, { role: 'assistant', content }]);
          controller.close();
        } catch (error) {
          controller.error(error);
        }
      },
      cancel: () => stream.abort(),   // the reader has left: the model stops, and so does the bill
    });
    return new Response(answer, { headers: { 'content-type': 'text/plain; charset=utf-8' } });
  }`;
    const browser = `import '@prismora/elements/ai-response';
  import '@prismora/elements/chat';                 // the conversation, its messages and the text box
  import { bookDemo } from './demos.js';            // your own code

  const chat = document.querySelector('pm-chat');
  const composer = document.querySelector('pm-composer');
  let writing;                                      // the request of the answer that is arriving

  function message(props, content) {
    const element = Object.assign(document.createElement('pm-chat-message'), props);
    element.append(content);
    chat.append(element);
    return element;
  }

  async function ask(question) {
    message({ from: 'me', name: 'You' }, question);
    const answer = document.createElement('pm-ai-response');
    const reply = message({ from: 'them', name: 'Assistant', variant: 'plain' }, answer);
    let problem = 'Failed. Ask again.';             // a status that says "failed" has the colour of an error
    writing = new AbortController();
    composer.busy = answer.streaming = true;        // Send becomes Stop
    try {
      const response = await fetch('/api/chat', { method: 'POST', body: question, signal: writing.signal });
      // Below 500 it is the text of api/chat.ts, for a person. Above, perhaps the error page of a proxy.
      if (!response.ok && response.status < 500) problem = \`Failed: \${await response.text()}\`;
      if (!response.ok) throw new Error(\`The server answered \${response.status}\`);
      const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        answer.write(value);                        // redraws only what changed
      }
    } catch {
      reply.status = writing.signal.aborted ? 'Stopped' : problem;
    } finally {
      composer.busy = answer.streaming = false;
    }
  }

  composer.addEventListener('pm-send', (event) => ask(event.detail.value));
  composer.addEventListener('pm-stop', () => writing.abort());

  // A button with an action, a suggestion or a sent form. Nothing happens unless you do it here.
  chat.addEventListener('pm-action', (event) => {
    if (composer.busy) return event.preventDefault();   // one answer at a time: a form stays open
    const { action, params, values, text } = event.detail;
    if (action === 'book_demo') bookDemo(values);
    ask(text);                                          // and the model hears about it
  });`;
    const markup = `<pm-chat label="Conversation" style="block-size: 24rem">
    <pm-chat-message from="them" name="Assistant" variant="plain">Ask me about your sales.</pm-chat-message>
  </pm-chat>
  <pm-composer label="Ask the assistant"></pm-composer>
  <script type="module" src="chat.js"><\/script>`;
    const format = `Sales were **$48,210** last week, up 12%.

  \`\`\`ui
  {"type":"grid","children":[
    {"type":"stat","label":"Revenue","value":"$48,210","delta":"+12%","trend":"up"},
    {"type":"stat","label":"Orders","value":"1,284","delta":"+8%","trend":"up"}
  ]}
  \`\`\`

  - Orders rose from 1,188 to 1,284.
  - The **Business** plan made up 61% of revenue.`;
    const react = `import { AiResponse } from '@prismora/elements/react';

  export function Answer({ text, busy, onAsk }: { text: string; busy: boolean; onAsk: (text: string) => void }) {
    return <AiResponse value={text} streaming={busy} onPmAction={(event) => onAsk(event.detail.text)} />;
  }`;
    const tool = `import { checkUi, uiTool } from '@prismora/elements/ai';

  const { name, description, schema } = uiTool();     // show_ui, with the JSON Schema of every component
  const stream = client.messages.stream({
    model: 'claude-opus-5-6',
    max_tokens: 64000,
    system,
    messages,
    tools: [{ name, description, input_schema: schema, eager_input_streaming: true }],
  });

  // While it streams, \`input_json_delta\` events carry the tool's input in pieces (\`event.delta.partial_json\`).
  // Send them on and give the element the JSON so far: text that is still arriving is fine.
  //   answer.ui = jsonSoFar;

  const message = await stream.finalMessage();
  for (const block of message.content) {
    if (block.type !== 'tool_use' || block.name !== name) continue;
    // The same check the element runs. Report the problems in the tool_result, and the model corrects itself.
    const { problems } = checkUi(block.input);
  }`;
    const limits = `<pm-ai-response images="off" heading-level="2"></pm-ai-response>

  <script type="module">
    const answer = document.querySelector('pm-ai-response');
    // Decide about every link and picture yourself, after the built-in check.
    answer.allowUrl = (url, kind) => kind === 'link' || new URL(url, location.href).host === 'cdn.example.com';
    // What was left out of the last answer, and why.
    console.log(answer.problems);
  <\/script>`;
    const types = `import { checkUi, uiPrompt, uiTool, type UiPromptOptions } from '@prismora/elements/ai';

  const options = { types: ['stat', 'grid', 'table', 'chart'], actions: [], compact: true } satisfies UiPromptOptions;
  const system = uiPrompt(options); // For Markdown with fenced UI.
  const tool = uiTool(options);     // For structured tool input.

  // Apply the same policy to streamed Markdown and tool output.
  answer.types = options.types;
  answer.actions = options.actions;
  // On a tool call, validate its input before displaying it.
  const { nodes, problems } = checkUi(toolInput, options);
  answer.ui = nodes;`;
  return (
    <><h1 class="s-ai-responses-page">AI responses</h1>
<p class="pm-lead s-ai-responses-page">
Let the model in your product answer with interface instead of a wall of text: numbers as stats, results as tables and
  charts, next steps as buttons, questions as forms. All of it in your theme, and safe to draw while it streams.
</p>
<div class="site-demo-box ai-demo s-ai-responses-page"><div class="pm-cluster pm-gap-2" role="group" aria-label="Example questions">{each(Object.values(SAMPLES), (sample) => (<><button class="pm-button" data-variant="outline" data-size="sm" onClick={() => play(sample)}>{sample.label}</button></>))}</div>
<div class="ai-cols"><section aria-label="What the model writes"><h2 class="pm-eyebrow ai-label" id="what-the-model-writes">What the model writes</h2>
<pre class="ai-source" role="region" aria-label="The model's answer as text" ref={attach(scrollable)}>{source.value}</pre></section>
<section aria-label="What the reader sees"><h2 class="pm-eyebrow ai-label" id="what-the-reader-sees">What the reader sees</h2>
{/* A card holding the conversation: the question is Prismora's chat message (sent), the answer pm-ai-response. */}
<div class="pm-card ai-answer"><div class="pm-message ai-question" data-from="me"><p class="pm-message-bubble">{question.value}</p></div>
<pm-ai-response heading-level="3" ref={refTo(answer, 'pm-ai-response')}></pm-ai-response></div></section></div>
<p class="ai-event" aria-live="polite">{(last.value) ? (<><code>pm-action</code>{' '}{last.value}</>) : (<>Use a button, a suggestion or the form in an answer: the event it fires shows here.</>)}</p></div>
<h2 class="s-ai-responses-page" id="how">How it works</h2>
<ol class="s-ai-responses-page"><li><strong>The model learns the components.</strong>{' '}<code>uiPrompt()</code>{' '}returns instructions and the available props in {fullCharacters.toLocaleString('en')} characters.{' '}<code>uiPrompt({'{ compact: true }'})</code>{' '}omits examples and explanations for a total of {compactCharacters.toLocaleString('en')} characters. Token counts depend on the model.</li>
<li><strong>It answers in Markdown</strong>, and where a component is clearer than prose it adds a fenced block with the language{' '}<code>ui</code>{' '}that holds JSON.</li>
<li><strong><code>&lt;pm-ai-response&gt;</code>{' '}draws it.</strong>{' '}Text becomes headings, lists, tables and code blocks; each{' '}<code>ui</code>{' '}block becomes Prismora elements. What the model wrote is checked first, and nothing in it ever becomes HTML.</li></ol>
<p class="s-ai-responses-page">
One typed list of components (<code>UI_CATALOG</code>) is the source of the prompt, the JSON Schema, the check and the
  renderer, so they cannot disagree. This is the same idea as other typed-component formats for model output, built on
  the Prismora elements you already use: there is nothing to map and no second design to maintain.
</p>
<h2 class="s-ai-responses-page" id="start">Quick start</h2>
<p class="s-ai-responses-page">On the server, add the prompt to your system prompt and stream the model's text. This example uses the Claude API:</p>
<Code lang="js" file="api/chat.ts" code={server} />
<p class="s-ai-responses-page">In the browser, each question gets a message and an answer of its own, and the text goes into the answer as it arrives:</p>
<Code lang="js" file="chat.js" code={browser} />
<Code lang="markup" code={markup} />
<p class="s-ai-responses-page">
The prompt is plain text. With OpenAI, Gemini or a model you host, put{' '}<code>uiPrompt()</code>{' '}into the system (or
  developer) instruction the same way, and write the text you receive into the element. Nothing here depends on one
  provider.
</p>
<h2 class="s-ai-responses-page" id="format">The format</h2>
<Code lang="text" code={format} />
<ul class="s-ai-responses-page"><li>A{' '}<code>ui</code>{' '}block holds one component or an array of them. A component is an object with{' '}<code>type</code>{' '}and that type's props; containers take{' '}<code>children</code>, an array of components and strings.</li>
<li>Strings in{' '}<code>children</code>{' '}and props of the kind{' '}<em>text</em>{' '}may use inline Markdown.</li>
<li>The Markdown around it is the Markdown models write anyway: headings, lists and task lists, tables, quotes, notes (<code>&gt; [!WARNING]</code>), code fences, links and emphasis.</li>
<li>The fence may also be named{' '}<code>prismora</code>{' '}or{' '}<code>pm-ui</code>.</li></ul>
<h2 class="s-ai-responses-page" id="components">Components</h2>
<p class="s-ai-responses-page">Props marked{' '}<code>?</code>{' '}are optional. The full kinds and choices are in the prompt (<code>uiPrompt()</code>) and in the schema (<code>uiSchema()</code>).</p>
<div class="pm-scroll-x s-ai-responses-page" role="group" aria-label="Components of an answer" ref={attach(scrollable)}><table class="pm-table"><thead><tr><th>Type</th><th>What it is</th><th>Props</th></tr></thead>
<tbody>{each(rows, (row) => (<><tr><td><code>{row.type}</code></td>
<td>{row.about}{(row.within) ? (<><span class="pm-muted">Inside{' '}<code>{row.within}</code>.</span></>) : null}</td>
<td class="ai-props">{each(row.props, (prop) => (<><code>{prop}</code></>))}{(row.children) ? (<><code>children</code></>) : null}</td></tr></>))}</tbody></table></div>
<p class="s-ai-responses-page">Use one set of options to give the model fewer components and check its answer.</p>
<Code lang="js" code={types} />
<p class="s-ai-responses-page">
Pass the same options to{' '}<code>checkUi</code>,{' '}<code>renderUi</code>{' '}or{' '}<code>renderMarkdown</code>. A prompt alone cannot enforce the policy.
Set the <code>types</code> and <code>actions</code> properties on <code>&lt;pm-ai-response&gt;</code> before the first chunk. They apply to Markdown blocks in <code>value</code> and to <code>ui</code>.
An empty{' '}<code>types</code>{' '}list disables all components. Include both parent and child types for tabs, accordions and forms.
An empty{' '}<code>actions</code>{' '}list removes forms and named actions. The prompt assumes this by default. The schema, tool and checker allow the full catalogue when you omit both lists.
Always authorize actions in your app before using their parameters. The catalogue excludes password fields and bounds chart dimensions and rating sizes. Keep secrets out of model-generated forms and review submitted fields before forwarding them to a model.
</p>
<h2 class="s-ai-responses-page" id="actions">Buttons, suggestions and forms</h2>
<p class="s-ai-responses-page">
Components never do anything themselves. A button with an{' '}<code>action</code>, a picked suggestion and a sent form fire{' '}
<code>pm-action</code>{' '}on the element, and your code decides. The event's detail:
</p>
<table class="pm-table s-ai-responses-page"><thead><tr><th>Field</th><th>Holds</th></tr></thead>
<tbody><tr><td><code>action</code></td><td>The name of the action, one of those you declared in{' '}<code>uiPrompt({'{ actions }'})</code>. A suggestion reports{' '}<code>reply</code>.</td></tr>
<tr><td><code>params</code></td><td>Data the model attached to the button or form.</td></tr>
<tr><td><code>values</code></td><td>A form's values by field name: text as strings, sliders and ratings as numbers, checkboxes and switches as true or false.</td></tr>
<tr><td><code>label</code></td><td>The text of the button or suggestion.</td></tr>
<tr><td><code>text</code></td><td>A sentence to send to the model as the next user message.</td></tr></tbody></table>
<p class="s-ai-responses-page">
A form checks its required fields before it reports, and is locked once it was sent (call{' '}
<code>event.preventDefault()</code>{' '}to keep it open). Treat{' '}<code>action</code>,{' '}<code>params</code>{' '}and{' '}
<code>values</code>{' '}like any input from outside: the model chose them, so check them on your server before acting.
</p>
<h2 class="s-ai-responses-page" id="streaming">While it streams</h2>
<ul class="s-ai-responses-page"><li>Set{' '}<code>streaming</code>{' '}while text arrives, and assign{' '}<code>value</code>{' '}(or call{' '}<code>write(chunk)</code>) as often as you like. Only what changed is drawn again: a finished chart does not flicker while the next paragraph is written, and what a reader typed, opened or selected stays. Between two drawings the page has at least as much time for everything else as the last one took.</li>
<li>Containers and text appear as they arrive. A chart, a table or a stat appears once all of it is there, so readers never see half a table.</li>
<li>Unfinished Markdown is read as what it will become: an open code fence is a code block,{' '}<code>**bol</code>{' '}is bold.</li>
<li>The element sets{' '}<code>aria-busy</code>{' '}while it streams. Put it in a{' '}<code>pm-chat-message</code>{' '}for the announcement of a finished answer.</li></ul>
<h2 class="s-ai-responses-page" id="safety">Safety</h2>
<p class="s-ai-responses-page">An answer is untrusted input: the model can be wrong, and text it read (a web page, a document, an email) can try to steer it. What the browser sends to your server is untrusted too: anybody can call that address with anything.</p>
<ul class="s-ai-responses-page"><li><strong>No HTML, ever.</strong>{' '}The answer is parsed into data and drawn with{' '}<code>createElement</code>{' '}and text nodes.{' '}<code>&lt;script&gt;</code>{' '}or{' '}<code>&lt;img onerror&gt;</code>{' '}in an answer shows as text.</li>
<li><strong>Only the catalogue.</strong>{' '}Unknown components and props are left out; values are checked against their kind. There is no way to set a style, a class, an event handler or an arbitrary attribute.</li>
<li><strong>Addresses are checked.</strong>{' '}Links may be http(s), mailto, tel or paths of your site; pictures http(s) or inline PNG, JPEG, GIF and WebP. Never{' '}<code>javascript:</code>{' '}or{' '}<code>data:</code>{' '}documents. Links to other sites open in a new tab without access to yours.</li>
<li><strong>Pictures can leak.</strong>{' '}The address of a picture is requested as soon as it is drawn, and can carry text from the conversation to another server. Set{' '}<code>images="off"</code>, or allow only your own hosts with{' '}<code>allowUrl</code>, when the model reads content you do not control.</li>
<li><strong>Limits.</strong>{' '}At most {UI_LIMITS.nodes} components and {UI_LIMITS.depth} levels of nesting in one block (<code>UI_LIMITS</code>; give <code>checkUi</code> others).</li>
<li><strong>Actions are yours.</strong>{' '}Nothing is sent or changed until your{' '}<code>pm-action</code>{' '}handler does it.</li>
<li><strong>The chat address is yours to guard.</strong>{' '}Every question is paid by you. Ask for a sign-in, limit how often and how much one person may ask, and take only the new question from the browser, as the <a href="#start">quick start</a> does. A page that sends the whole conversation can also send orders in your name (the role{' '}<code>system</code>), answers the model never gave, and files.</li></ul>
<Code lang="markup" code={limits} />
<h2 class="s-ai-responses-page" id="frameworks">Frameworks</h2>
<p class="s-ai-responses-page">The element has a wrapper in every framework package, like every other component:</p>
<Code lang="js" file="Answer.tsx" code={react} />
<Code lang="markup" file="Answer.vue" code={`<script setup lang="ts">
import { AiResponse } from '@prismora/elements/vue';
defineProps<{ text: string; busy: boolean }>();
defineEmits<{ ask: [text: string] }>();
<\/script>

<template>
  <AiResponse :value="text" :streaming="busy" @pm-action="$emit('ask', $event.detail.text)" />
</template>`} />
<p class="s-ai-responses-page">
The elements an answer uses are loaded the first time an answer needs them, so the chat costs what its answers show.
  On a server,{' '}<code>@prismora/elements/ai</code>{' '}has no DOM: the prompt, the schema and the check run in Node, Bun,
  Deno and edge runtimes.
</p>
<h2 class="s-ai-responses-page" id="tool">As a tool instead of a block</h2>
<p class="s-ai-responses-page">
Where you prefer tool use (or structured output) to a fenced block,{' '}<code>uiTool()</code>{' '}is a tool named{' '}
<code>show_ui</code>{' '}whose input is{' '}<code>{'{ ui: [...] }'}</code>. Give that input to the element's{' '}
<code>ui</code>{' '}property; it is drawn after{' '}<code>value</code>.
</p>
<Code lang="js" code={tool} />
<p class="s-ai-responses-page">
The fenced block is the default because it works with every model, streams with the text, and keeps text and
  components in the order the model wrote them.
</p>
<h2 class="s-ai-responses-page" id="evaluate">Check a model’s answers</h2>
<p class="s-ai-responses-page">
From a Prismora repository checkout, run{' '}<code>bun tools/ai-eval.ts</code>{' '}to check the catalogue, schema, tool and prompt sizes offline.
It also replays six manually recorded compact answers from the development session. These are regression fixtures from the same context as the implementation. They cannot establish how a model performs on new tasks.
</p>
<Code lang="shell" code={`bun tools/ai-eval.ts --prompts > prompts.json
bun tools/ai-eval.ts --input answers.json`} />
<p class="s-ai-responses-page">
For a fresh comparison, send each system prompt and request to your model in a separate conversation.
Record a JSON array with one{' '}<code>{'{ model, mode, id, answer }'}</code>{' '}object per task for each model and mode.
Use the supplied{' '}<code>id</code>{' '}and{' '}<code>mode</code>{' '}(<code>full</code>{' '}or{' '}<code>compact</code>) and keep the raw answer as a string.
The report separates answers accepted without repairs from those that also contain the requested facts. The command exits unsuccessfully for incomplete sets or failed tasks.
</p>
<h2 class="s-ai-responses-page" id="api">API</h2>
<table class="pm-table s-ai-responses-page"><thead><tr><th>From{' '}<code>@prismora/elements/ai</code></th><th>Does</th></tr></thead>
<tbody><tr><td><code>uiPrompt({'{ actions?, types?, compact? }'})</code></td><td>The instructions for the model.</td></tr>
<tr><td><code>uiSchema(options)</code>,{' '}<code>uiTool(options)</code></td><td>JSON Schema of the components, and the{' '}<code>show_ui</code>{' '}tool that carries it.</td></tr>
<tr><td><code>checkUi(value, limits?)</code></td><td>Cleans what a model wrote:{' '}<code>{'{ nodes, problems }'}</code>.</td></tr>
<tr><td><code>uiOf(value)</code></td><td>The components of an answer: a{' '}<code>ui</code>{' '}block as it is, the{' '}<code>show_ui</code>{' '}tool's input without its{' '}<code>{'{ ui }'}</code>.</td></tr>
<tr><td><code>renderMarkdown(text, options?)</code>,{' '}<code>renderUi(ui, options?)</code></td><td>Draw without the element; return a fragment. It uses the classes for layout and text. The element brings their rules; here, with{' '}<code>base.css</code>{' '}alone, load{' '}<code>layout.css</code>{' '}and{' '}<code>typography.css</code>.</td></tr>
<tr><td><code>watchActions(root, report)</code></td><td>Reports the actions used inside what you drew.</td></tr>
<tr><td><code>parseMarkdown</code>,{' '}<code>parsePartial</code>,{' '}<code>safeUrl</code></td><td>The parts, for your own renderer.</td></tr>
<tr><td><code>UI_CATALOG</code>,{' '}<code>UI_TYPES</code></td><td>The components and their props, as data.</td></tr></tbody></table>
<p class="s-ai-responses-page">The element's attributes, properties and event are on the{' '}<a href="/components/ai-response">component page</a>. For an assistant that writes your{' '}<em>code</em>{' '}with Prismora, see{' '}<a href="/docs/ai">AI, MCP &amp; CLI</a>.</p>
<h2 class="s-ai-responses-page" id="others">Using another message format</h2>
<p class="s-ai-responses-page">
Prismora supplies its own response format. The same catalogue of{' '}<strong>{UI_TYPES.length}</strong>{' '}component types
works in Markdown <code>ui</code> blocks and the <code>show_ui</code> tool. Both work with your existing chat transport.
</p>
<p class="s-ai-responses-page">
If your provider sends a different structure, map the fields your app supports to Prismora nodes. Call{' '}
<code>checkUi()</code> on the result, handle any <code>problems</code> and pass the returned <code>nodes</code> to{' '}
<code>pm-ai-response</code> through its <code>ui</code> property. Authorise each requested action on your server before running it.
</p></>
  )
}
