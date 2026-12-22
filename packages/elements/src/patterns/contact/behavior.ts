/**
 * Behaviour of the contact page: the topic decides the answer time and whether the invoice number is asked, the
 * fields are checked, and sending has a waiting state and a confirmation with a reference.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `send` (in data.ts) with a request to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmTextarea } from '../../components/textarea';
import type { PmSelect } from '../../components/select';
import type { PmResult } from '../../components/result';
import type { PmInput } from '../../components/input';
import type { PmCheckbox } from '../../components/checkbox';
import { type ContactData, send } from './data';
import { closestTarget, refs } from '../../utils/dom';
import { optionOf } from '../../utils/collection';


export function setup(root: HTMLElement, data: ContactData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const form = ref<HTMLFormElement>('form');
  const name = ref<PmInput>('name');
  const email = ref<PmInput>('email');
  const topic = ref<PmSelect>('topic');
  const invoice = ref<PmInput>('invoice');
  const message = ref<PmTextarea>('message');
  const submit = ref<HTMLElement & { loading: boolean; focus(): void }>('submit');
  const current = () => optionOf(data.topics, topic.value || data.topic);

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
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    invoice.error = current().order && !/^INV-\d{4}-\d+$/i.test(invoice.value.trim()) ? 'Enter the number as it is on the invoice, like INV-2026-11.' : '';
    message.error = text.length >= 20 ? '' : text ? `Add a little more detail (${text.length} of 20 characters).` : 'Write your message.';
    const wrong = [name, email, invoice, message].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    submit.loading = true;
    const { reference } = await send({ name: name.value.trim(), email: address, topic: current().value, text });
    if (off.signal.aborted) return;
    submit.loading = false;
    const copy = ref<PmCheckbox>('copy').checked;
    ref<PmResult>('done').description = `Reference ${reference}. ${current().answer}${copy ? ` A copy is on its way to ${address}.` : ''}`;
    form.hidden = true;
    ref<PmResult>('done').hidden = false;
  }, on);
  form.addEventListener('pm-input', (e) => { const field = e.target; if (field instanceof HTMLElement && 'error' in field && field.error) field.error = ''; }, on);

  root.addEventListener('click', (e) => {
    if (!closestTarget(e, '[data-action="again"]')) return;
    submit.focus();
    form.reset();
    showTopic();
    ref<PmResult>('done').hidden = true;
    form.hidden = false;
    message.focus();
  }, on);

  return () => off.abort();
}
