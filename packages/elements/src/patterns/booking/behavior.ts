/**
 * Behaviour of the booking page: the free times follow the day and the length of the service, weekends cannot be
 * picked, the summary follows every choice, the details are checked, and a confirmed booking can be saved as a
 * calendar file.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Replace `slotsFor` and `book` (in data.ts) with requests to your server.
 */
import { isEmailAddress } from '../../utils/validate';
import type { PmResult } from '../../components/result';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmListItem } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmButton } from '../../components/button';
import { downloadFile } from '../../utils/download';
import { type BookingData, book, isWeekend, longDate, nextWorkday, slotsFor } from './data';
import { closestTarget, refs } from '../../utils/dom';
import { optionOf } from '../../utils/collection';

type Field = HTMLElement & { value: string; error?: string; focus(): void };
type Slot = HTMLElement & { value: string; pressed: boolean; disabled: boolean };

export function setup(root: HTMLElement, data: BookingData): () => void {
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const service = ref<PmRadioGroup>('service');
  const calendar = ref<Field & { min: string; isDateDisabled?: (iso: string) => boolean }>('calendar');
  const slots = ref('slots');
  const name = ref<PmInput>('name');
  const email = ref<PmInput>('email');
  const form = ref<HTMLFormElement>('form');
  const chosen = () => optionOf(data.services, service.value || data.service);
  let time = '';
  let reference = '';

  /* ---- The summary follows every choice ---- */
  const sum = () => {
    const s = chosen();
    Object.assign(ref<PmListItem>('sum-service'), { heading: s.label, description: `${s.minutes} minutes` });
    Object.assign(ref<PmListItem>('sum-date'), { heading: longDate(calendar.value) });
    Object.assign(ref<PmListItem>('sum-time'), { heading: time || 'Not chosen yet' });
    ref('price').textContent = s.price;
  };
  /* ---- The times of the chosen day, for the chosen length ---- */
  const showSlots = () => {
    const list = slotsFor(calendar.value, chosen().minutes);
    const free = list.filter((slot) => !slot.taken);
    if (!free.some((slot) => slot.time === time)) time = '';
    slots.replaceChildren(...list.map((slot) => Object.assign(document.createElement('pm-toggle'), { value: slot.time, textContent: slot.time, disabled: slot.taken, pressed: slot.time === time })));
    slots.hidden = free.length === 0;
    ref<PmEmptyState>('full').hidden = free.length > 0;
    ref('free').textContent = `${free.length} free on ${longDate(calendar.value)}`;
    sum();
  };
  slots.addEventListener('pm-change', (e) => {
    const picked = closestTarget<Slot>(e, 'pm-toggle');
    if (!picked) return;
    time = picked.pressed ? picked.value : '';
    for (const other of slots.querySelectorAll<Slot>('pm-toggle')) if (other !== picked) other.pressed = false;
    ref('time-error').hidden = true;
    sum();
  }, on);
  service.addEventListener('pm-change', showSlots, on);
  calendar.addEventListener('pm-change', showSlots, on);

  /* ---- Confirm ---- */
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    name.error = name.value.trim() ? '' : 'Enter your name.';
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    ref('time-error').hidden = time !== '';
    if (!time) { slots.querySelector<Slot>('pm-toggle:not([disabled])')?.focus(); return; }
    const wrong = [name, email].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const button = ref<PmButton>('submit');
    button.loading = true;
    ({ reference } = await book({ service: chosen().value, date: calendar.value, time, name: name.value.trim(), email: address }));
    if (off.signal.aborted) return;
    button.loading = false;
    ref<PmResult>('done').description = `${chosen().label} on ${longDate(calendar.value)} at ${time}. Reference ${reference}. A confirmation is on its way to ${address}.`;
    for (const part of ['form', 'intro']) ref(part).hidden = true;
    ref<PmResult>('done').hidden = false;
  }, on);
  form.addEventListener('pm-input', (e) => { const field = e.target; if (field instanceof HTMLElement && 'error' in field && field.error) field.error = ''; }, on);

  root.addEventListener('click', (e) => {
    const action = closestTarget<HTMLElement>(e, '[data-action]')?.dataset['action'];
    if (action === 'again') {
      time = '';
      showSlots();
      for (const part of ['form', 'intro']) ref(part).hidden = false;
      ref<PmResult>('done').hidden = true;
    }
    if (action === 'calendar') {
      // A calendar file (.ics) every calendar app can open.
      const start = `${calendar.value.replaceAll('-', '')}T${time.replaceAll(':', '')}00`;
      const [h = 0, m = 0] = time.split(':').map(Number);
      const until = new Date(`${calendar.value}T00:00:00`);
      until.setHours(h, m + chosen().minutes);
      const pad = (n: number) => `${n}`.padStart(2, '0');
      const end = `${calendar.value.replaceAll('-', '')}T${pad(until.getHours())}${pad(until.getMinutes())}00`;
      const file = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lumen//Booking//EN', 'BEGIN:VEVENT', `UID:${reference}@lumen.example`, `DTSTART:${start}`, `DTEND:${end}`, `SUMMARY:${chosen().label} with Lumen`, `DESCRIPTION:Reference ${reference}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      downloadFile(`lumen-${reference}.ics`, file, 'text/calendar');
    }
  }, on);

  // The page may have been built on an earlier day: start from the next working day from now.
  customElements.whenDefined('pm-calendar').then(() => {
    if (off.signal.aborted) return;
    const first = nextWorkday();
    calendar.isDateDisabled = (iso) => isWeekend(new Date(`${iso}T12:00:00`));
    calendar.min = first;
    if (calendar.value < first) calendar.value = first;
    showSlots();
  });

  return () => off.abort();
}
