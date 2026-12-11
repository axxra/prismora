/**
 * Behaviour of the assistant page: a question (typed, or picked from the suggestions) gets an answer that streams
 * word by word and can be stopped; each answer can be copied, rated and asked again; "New chat" starts over.
 * An answer is drawn by `<pm-ai-response>`: Markdown and components, and its follow-up questions ask the next one.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `ask` (in data.ts) with a request to your model.
 */
import { toast } from '../../toast';
import { type AssistantData, ask } from './data';
import { setup as setupShell } from '../app-shell/behavior';

type Bubble = HTMLElement & { streaming: boolean };
type Answer = HTMLElement & { value: string; streaming: boolean };

export function setup(root: HTMLElement, data: AssistantData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const region = ref('region');
  const thread = ref('thread');
  const composer = ref<HTMLElement & { busy: boolean; focus(): void }>('composer');
  /** Stops the answer that is streaming, if one is. */
  let stop: (() => void) | undefined;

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

  const say = (prompt: string, again = false) => {
    const question = prompt.trim();
    if (!question || stop) return;
    region.dataset['state'] = 'ready';
    if (!again) thread.append(make('pm-chat-message', { from: 'me', name: 'You', textContent: question }));
    const bubble = make('pm-chat-message', { from: 'them', name: 'Assistant', variant: 'plain', streaming: true }) as unknown as Bubble;
    const body = make('pm-ai-response', { streaming: true }) as unknown as Answer;
    bubble.append(body);
    thread.append(bubble);
    composer.busy = true;
    stop = ask(question, (text) => { body.value = text; }, (text) => {
      stop = undefined;
      if (off.signal.aborted) return;
      bubble.streaming = false;
      body.streaming = false;
      composer.busy = false;
      if (!text) body.value = 'Stopped.';
      addActions(bubble, question, text);
    }, again);
  };

  composer.addEventListener('pm-send', (e) => say((e as CustomEvent<{ value: string }>).detail.value), on);
  composer.addEventListener('pm-stop', () => stop?.(), on);
  ref('ideas').addEventListener('pm-select', (e) => say((e as CustomEvent<{ value: string }>).detail.value), on);
  // A follow-up question of an answer (or any other action in it) is the next message.
  thread.addEventListener('pm-action', (e) => say((e as CustomEvent<{ text: string }>).detail.text), on);

  /* ---- Feedback: one of the two, or none ---- */
  thread.addEventListener('pm-change', (e) => {
    const toggle = (e.target as Element).closest<HTMLElement & { pressed: boolean }>('[data-feedback]');
    if (!toggle?.pressed) return;
    const other = toggle.parentElement!.querySelector<HTMLElement & { pressed: boolean }>(`[data-feedback="${toggle.dataset['feedback'] === 'up' ? 'down' : 'up'}"]`);
    if (other) other.pressed = false;
    toast({ title: 'Thanks for the feedback', id: 'feedback' });
  }, on);

  root.addEventListener('click', (e) => {
    const button = (e.target as Element).closest<HTMLElement>('[data-action]');
    const action = button?.dataset['action'];
    if (action === 'suggest') say(button!.dataset['prompt'] ?? '');
    if (action === 'retry' && !stop) {
      const bubble = button!.closest<HTMLElement>('pm-chat-message')!;
      const prompt = bubble.dataset['prompt'] ?? '';
      bubble.remove();
      say(prompt, true);
    }
    if (action === 'new') {
      stop?.();
      thread.replaceChildren();
      region.dataset['state'] = 'empty';
      composer.focus();
    }
  }, on);

  // The answer that is on the page at the start gets its actions too.
  const first = thread.querySelector<HTMLElement>('pm-chat-message[variant="plain"]');
  if (first) addActions(first, data.first.question, data.first.answer);

  return () => { off.abort(); stop?.(); stopShell(); };
}
