/**
 * Behaviour of the survey: the follow-up question depends on the score, the email field shows when contact is
 * allowed, the bar counts the answered questions, sending checks what is required, and the answers can be changed
 * afterwards.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `send` (in data.ts) with a request to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmToggleGroup } from '../../components/toggle-group';
import type { PmTextarea } from '../../components/textarea';
import type { PmSwitch } from '../../components/switch';
import type { PmResult } from '../../components/result';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmProgress } from '../../components/progress';
import type { PmInput } from '../../components/input';
import type { PmCheckboxGroup } from '../../components/checkbox-group';
import type { PmButton } from '../../components/button';
import { type SurveyData, followUp, send } from './data';
import { closestTarget, refs } from '../../utils/dom';


export function setup(root: HTMLElement, data: SurveyData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const form = ref<HTMLFormElement>('form');
  const score = ref<PmToggleGroup>('score');
  const reason = ref<PmTextarea>('reason');
  const frequency = ref<PmRadioGroup>('frequency');
  const parts = ref<PmCheckboxGroup>('parts');
  const contact = ref<PmSwitch>('contact');
  const email = ref<PmInput>('email');
  const ratings = () => [...root.querySelectorAll<HTMLElement & { value: number }>('[data-aspect]')];
  const rated = () => ratings().every((rating) => Number(rating.value) > 0);

  /* ---- What follows from the answers so far ---- */
  const follow = () => {
    reason.hidden = score.value === '';
    if (!reason.hidden) Object.assign(reason, followUp(Number(score.value)));
    email.hidden = !contact.checked;
    const answered = [score.value !== '', Boolean(frequency.value), Boolean(parts.value), rated()].filter(Boolean).length;
    ref<PmProgress>('progress').value = answered;
    ref('progress-text').textContent = answered === data.required ? 'All answered. Ready to send.' : `${answered} of ${data.required} answered`;
    if (rated()) ref('ratings-error').hidden = true;
  };
  form.addEventListener('pm-change', (e) => { const field = e.target; if (field instanceof HTMLElement && 'error' in field && field.error) field.error = ''; follow(); }, on);
  form.addEventListener('pm-input', (e) => { const field = e.target; if (field instanceof HTMLElement && 'error' in field && field.error) field.error = ''; }, on);

  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    score.error = score.value === '' ? 'Choose a number from 0 to 10.' : '';
    reason.error = !reason.hidden && followUp(Number(score.value)).required && !reason.value.trim() ? 'Tell us what went wrong, in a few words.' : '';
    frequency.error = frequency.value ? '' : 'Choose one.';
    parts.error = parts.value ? '' : 'Choose at least one.';
    ref('ratings-error').hidden = rated();
    email.error = contact.checked && !isEmailAddress(address) ? 'Enter the email we may write to.' : '';
    const wrong = [score, reason, frequency, parts].find((field) => field.error) ?? (rated() ? undefined : ratings().find((rating) => !Number(rating.value))) ?? (email.error ? email : undefined);
    if (wrong) { wrong.scrollIntoView({ block: 'center' }); wrong.focus(); return; }
    const button = ref<PmButton>('submit');
    button.loading = true;
    await send({ score: score.value, reason: reason.value, frequency: frequency.value, parts: parts.value, email: contact.checked ? address : '' });
    if (off.signal.aborted) return;
    button.loading = false;
    ref<PmResult>('done').description = `You gave us ${score.value} out of 10.${contact.checked ? ` We may write to ${address}.` : ''} Your answers are with the product team.`;
    ref('flow').hidden = true;
    ref<PmResult>('done').hidden = false;
  }, on);

  root.addEventListener('click', (e) => {
    const action = closestTarget<HTMLElement>(e, '[data-action]')?.dataset['action'];
    if (action === 'edit') { ref<PmResult>('done').hidden = true; ref('flow').hidden = false; }
    if (action === 'clear') {
      form.reset();
      for (const rating of ratings()) rating.value = 0;
      for (const field of [score, reason, frequency, parts, email]) field.error = '';
      ref('ratings-error').hidden = true;
      // The elements take their start values on the next frame; count again then.
      requestAnimationFrame(follow);
    }
  }, on);

  return () => off.abort();
}
