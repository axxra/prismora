/**
 * Behaviour of the contact page: the topic decides the answer time and whether the invoice number is asked, the
 * fields are checked, and sending has a waiting state and a confirmation with a reference.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `send` (in data.ts) with a request to your server.
 */
import { type ContactData, send } from './data';

type Field = HTMLElement & { value: string; error?: string; focus(): void };

export function setup(root: HTMLElement, data: ContactData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = <T extends HTMLElement = HTMLElement>(name: string) => root.querySelector<T>(`[data-ref="${name}"]`)!;
  const form = ref<HTMLFormElement>('form');
  const name = ref<Field>('name');
  const email = ref<Field>('email');
  const topic = ref<Field>('topic');
  const invoice = ref<Field>('invoice');
  const message = ref<Field>('message');
  const submit = ref<HTMLElement & { loading: boolean; focus(): void }>('submit');
  const current = () => data.topics.find((t) => t.value === (topic.value || data.topic)) ?? data.topics[0]!;

  const showTopic = () => {
    ref('answer').textContent = current().answer;
    invoice.hidden = !current().order;
    if (invoice.hidden) invoice.error = '';
  };
  topic.addEventListener('pm-change', showTopic, on);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    const text = message.value.trim();
    name.error = name.value.trim() ? '' : 'Enter your name.';
    email.error = !address ? 'Enter your email.' : /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address) ? '' : 'Enter a full email address, like you@company.com.';
    invoice.error = current().order && !/^INV-\d{4}-\d+$/i.test(invoice.value.trim()) ? 'Enter the number as it is on the invoice, like INV-2026-11.' : '';
    message.error = text.length >= 20 ? '' : text ? `Add a little more detail (${text.length} of 20 characters).` : 'Write your message.';
    const wrong = [name, email, invoice, message].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    submit.loading = true;
    const { reference } = await send({ name: name.value.trim(), email: address, topic: current().value, text });
    if (off.signal.aborted) return;
    submit.loading = false;
    const copy = ref<HTMLElement & { checked: boolean }>('copy').checked;
    (ref('done') as HTMLElement & { description?: string }).description = `Reference ${reference}. ${current().answer}${copy ? ` A copy is on its way to ${address}.` : ''}`;
    form.hidden = true;
    ref('done').hidden = false;
  }, on);
  form.addEventListener('pm-input', (e) => { const field = e.target as Field; if (field.error) field.error = ''; }, on);

  root.addEventListener('click', (e) => {
    if (!(e.target as Element).closest('[data-action="again"]')) return;
    submit.focus();
    form.reset();
    showTopic();
    ref('done').hidden = true;
    form.hidden = false;
    message.focus();
  }, on);

  return () => off.abort();
}
