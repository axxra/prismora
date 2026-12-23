/**
 * Behaviour of the assistant page: a question (typed, or picked from the suggestions) gets an answer that streams
 * word by word and can be stopped; each answer can be copied, rated and asked again; "New chat" starts over.
 * An answer is drawn by `<pm-ai-response>`: Markdown and components, and its follow-up questions ask the next one.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `ask` (in data.ts) with a request to your model.
 */
import type { PmAiResponse } from '../../components/ai-response';
import type { PmToggle } from '../../components/toggle-group';
import type { PmList } from '../../components/list';
import type { PmChat, PmChatMessage, PmComposer } from '../../components/chat';
import { toast } from '../../toast';
import { type AssistantData, ask } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { request } from '../../utils/request';
import { isRecord } from '../../utils/validate';

export function setup(root: HTMLElement, data: AssistantData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const region = ref('region');
  const thread = ref<PmChat>('thread');
  const composer = ref<PmComposer>('composer');
  /** The answer that is streaming, if one is: aborting it stops the words. */
  let answering: AbortController | undefined;
  /** The question that got no answer, for "Try again". */
  let unanswered = '';

  const make = (tag: string, props: Record<string, unknown>, attrs: Record<string, string> = {}) => {
    const el = Object.assign(document.createElement(tag), props);
    for (const [name, value] of Object.entries(attrs)) el.setAttribute(name, value);
    return el;
  };
  /** Copy, good answer, bad answer and try again, under a finished answer. */
  const addActions = (bubble: HTMLElement, prompt: string, text: string) => {
    const icon = (name: string) => make('pm-icon', { name });
    const up = make('pm-toggle', { size: 'sm', label: 'Good answer' }, { slot: 'actions', 'data-feedback': 'up' });
    const down = make('pm-toggle', { size: 'sm', label: 'Bad answer' }, { slot: 'actions', 'data-feedback': 'down' });
    up.append(icon('thumbs-up'));
    down.append(icon('thumbs-down'));
    bubble.dataset['prompt'] = prompt;
    bubble.append(
      make('pm-copy-button', { value: text, size: 'sm', variant: 'ghost', label: 'Copy the answer' }, { slot: 'actions' }),
      up, down,
      make('pm-button', { size: 'sm', variant: 'ghost', tone: 'neutral', icon: true, iconStart: 'rotate-ccw', label: 'Try again' }, { slot: 'actions', 'data-action': 'retry' }),
    );
  };

  const say = async (prompt: string, again = false) => {
    const question = prompt.trim();
    if (!question || answering) return;
    keepFocus(() => { region.dataset['state'] = 'ready'; ref('failed').hidden = true; }, () => thread);
    if (!again) thread.append(make('pm-chat-message', { from: 'me', name: 'You', textContent: question }));
    const bubble: PmChatMessage = Object.assign(document.createElement('pm-chat-message'), { from: 'them', name: 'Assistant', variant: 'plain', streaming: true });
    const body: PmAiResponse = Object.assign(document.createElement('pm-ai-response'), { streaming: true });
    bubble.append(body);
    thread.append(bubble);
    composer.busy = true;
    const stop = new AbortController();
    answering = stop;
    const answer = await request(() => ask(question, (text) => { body.value = text; }, stop.signal, again), { signal: off.signal });
    if (off.signal.aborted) return;
    answering = undefined;
    bubble.streaming = false;
    body.streaming = false;
    // "Stop" gives way to "Send", which waits for a text: the focus goes on to the field.
    keepFocus(() => { composer.busy = false; });
    const failed = !answer.ok && !stop.signal.aborted;
    ref('failed').hidden = !failed;
    if (failed) unanswered = question;
    if (failed && !body.value) { bubble.remove(); return; }
    if (!body.value) body.value = 'Stopped.';
    addActions(bubble, question, body.value);
  };

  composer.addEventListener('pm-send', (e) => void say(e.detail.value), on);
  composer.addEventListener('pm-stop', () => answering?.abort(), on);
  // Rows and answers fire these, and they bubble through the list and the thread, which declare no events of their own.
  ref<PmList>('ideas').addEventListener('pm-select', (e) => { const value = e instanceof CustomEvent && isRecord(e.detail) && typeof e.detail['value'] === 'string' ? e.detail['value'] : undefined; if (value) void say(value); }, on);
  // A follow-up question of an answer (or any other action in it) is the next message.
  thread.addEventListener('pm-action', (e) => { const text = e instanceof CustomEvent && isRecord(e.detail) && typeof e.detail['text'] === 'string' ? e.detail['text'] : undefined; if (text) void say(text); }, on);

  /* ---- Feedback: one of the two, or none ---- */
  thread.addEventListener('pm-change', (e) => {
    const toggle = closestTarget<PmToggle>(e, '[data-feedback]');
    if (!toggle?.pressed) return;
    const other = toggle.parentElement?.querySelector<PmToggle>(`[data-feedback="${toggle.dataset['feedback'] === 'up' ? 'down' : 'up'}"]`);
    if (other) other.pressed = false;
    toast({ title: 'Thanks for the feedback', id: 'feedback' });
  }, on);

  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const action = button?.dataset['action'];
    if (action === 'suggest') void say(button?.dataset['prompt'] ?? '');
    if (action === 'retry' && !answering) {
      const bubble = button?.closest('pm-chat-message');
      keepFocus(() => bubble?.remove(), () => thread);
      void say(bubble?.dataset['prompt'] ?? unanswered, true);
    }
    if (action === 'new') {
      answering?.abort();
      ref('failed').hidden = true;
      thread.replaceChildren();
      region.dataset['state'] = 'empty';
      composer.focus();
    }
  }, on);

  // The answer that is on the page at the start gets its actions too, once: a page can be started again.
  const first = thread.querySelector<HTMLElement>('[data-ref="first"]:not([data-prompt])');
  if (first) addActions(first, data.first.question, data.first.answer);

  return () => { off.abort(); answering?.abort(); stopShell(); };
}
