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
import type { PmButton } from '../../components/button';
import { type ContactData, send } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { optionOf } from '../../utils/collection';
import { request } from '../../utils/request';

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
  const done = ref<PmResult>('done');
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
    invoice.error = current().order && !/^INV-\d+$/i.test(invoice.value.trim()) ? 'Enter the number as it is on the invoice, like INV-4861.' : '';
    message.error = text.length >= 20 ? '' : text ? `Add a little more detail (${text.length} of 20 characters).` : 'Write your message.';
    const wrong = [name, email, invoice, message].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    // Taken now: the form can say something else by the time the answer comes.
    const next = `${current().answer}${ref<PmCheckbox>('copy').checked ? ` A copy is on its way to ${address}.` : ''}`;
    const sent = await request(() => send(new FormData(form)), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!sent.ok) return;
    done.description = `Reference ${sent.value.reference}. ${next}`;
    keepFocus(() => { form.hidden = true; done.hidden = false; }, () => done);
  }, on);
  form.addEventListener('pm-input', (e) => { const field = e.target; if (field instanceof HTMLElement && 'error' in field && field.error) field.error = ''; }, on);

  root.addEventListener('click', (e) => {
    if (!closestTarget(e, '[data-action="again"]')) return;
    form.reset();
    showTopic();
    keepFocus(() => { done.hidden = true; form.hidden = false; }, () => message);
  }, on);

  return () => off.abort();
}
