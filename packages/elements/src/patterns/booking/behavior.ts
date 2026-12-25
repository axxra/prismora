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
import type { PmTextarea } from '../../components/textarea';
import type { PmResult } from '../../components/result';
import type { PmRadioGroup } from '../../components/radio-group';
import type { PmListItem } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmEmptyState } from '../../components/empty-state';
import type { PmButton } from '../../components/button';
import { downloadFile } from '../../utils/download';
import { type BookingData, book, firstFree, isWeekend, longDate, nextWorkday, slotsFor } from './data';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { optionOf } from '../../utils/collection';
import { request } from '../../utils/request';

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
  /** What was booked, for the calendar file: the form can say something else by the time the answer comes. */
  let booking = { reference: '', title: '', date: '', time: '', minutes: 0 };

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
  const show = (booked: boolean) => {
    const done = ref<PmResult>('done');
    keepFocus(() => {
      for (const part of ['form', 'intro']) ref(part).hidden = booked;
      done.hidden = !booked;
    }, () => (booked ? done : service));
  };
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const address = email.value.trim();
    name.error = name.value.trim() ? '' : 'Enter your name.';
    email.error = !address ? 'Enter your email.' : isEmailAddress(address) ? '' : 'Enter a full email address, like you@company.com.';
    ref('time-error').hidden = time !== '';
    if (!time) { slots.querySelector<Slot>('pm-toggle:not([disabled])')?.focus(); return; }
    const wrong = [name, email].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const { value: wantedService, label: title, minutes } = chosen();
    const wanted = { service: wantedService, date: calendar.value, time, name: name.value.trim(), email: address, notes: ref<PmTextarea>('notes').value.trim() };
    const booked = await request(() => book(wanted), { button: ref<PmButton>('submit'), failed: ref('failed'), signal: off.signal });
    if (!booked.ok) return;
    booking = { ...wanted, title, minutes, reference: booked.value.reference };
    ref<PmResult>('done').description = `${title} on ${longDate(booking.date)} at ${booking.time}. Reference ${booking.reference}. A confirmation is on its way to ${address}.`;
    show(true);
  }, on);
  form.addEventListener('pm-input', (e) => { const field = e.target; if (field instanceof HTMLElement && 'error' in field && field.error) field.error = ''; }, on);

  root.addEventListener('click', (e) => {
    const action = closestTarget<HTMLElement>(e, '[data-action]')?.dataset['action'];
    if (action === 'again') {
      time = '';
      showSlots();
      show(false);
    }
    if (action === 'calendar') {
      // A calendar file (.ics, RFC 5545) every calendar app can open: times in UTC, texts with their commas escaped.
      const text = (value: string) => value.replace(/[\\;,]/g, '\\$&');
      const stamp = (ms: number) => `${new Date(ms).toISOString().replace(/[-:]/g, '').slice(0, 15)}Z`;
      const start = new Date(`${booking.date}T${booking.time}`).getTime();
      const file = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lumen//Booking//EN', 'BEGIN:VEVENT', `UID:${booking.reference}@lumen.example`, `DTSTAMP:${stamp(Date.now())}`,
        `DTSTART:${stamp(start)}`, `DTEND:${stamp(start + booking.minutes * 60_000)}`, `SUMMARY:${text(`${booking.title} with Lumen`)}`, `DESCRIPTION:${text(`Reference ${booking.reference}`)}`, 'END:VEVENT', 'END:VCALENDAR', ''].join('\r\n');
      downloadFile(`lumen-${booking.reference}.ics`, file, 'text/calendar');
    }
  }, on);

  // The page may have been built on an earlier day: start from the next working day from now.
  customElements.whenDefined('pm-calendar').then(() => {
    if (off.signal.aborted) return;
    const first = nextWorkday();
    calendar.isDateDisabled = (iso) => isWeekend(new Date(`${iso}T12:00:00`));
    calendar.min = first;
    if (calendar.value < first) calendar.value = firstFree(first, chosen().minutes);
    showSlots();
  });

  return () => off.abort();
}
