/**
 * Behaviour of the Calendar page: calendars to show or hide, the upcoming list, the event dialog (add, edit, move,
 * delete), export as an .ics file and the loading, empty and error states.
 *
 * It uses only the DOM and the elements' own properties, methods and events, so the same file works in React, Vue,
 * Svelte, Solid, Angular and plain HTML. Elements are found by `data-ref`, buttons by `data-action`.
 * Moving an event is done in its dialog (date and times), which works from the keyboard and on touch screens alike.
 */
import type { PmTimePicker } from '../../components/time-picker';
import type { PmSwitch } from '../../components/switch';
import type { PmSelect } from '../../components/select';
import type { PmList } from '../../components/list';
import type { PmInput } from '../../components/input';
import type { PmDatePicker } from '../../components/date-picker';
import type { PmCheckboxGroup } from '../../components/checkbox-group';
import type { PmButton } from '../../components/button';
import type { PmDialog } from '../../components/dialog';
import type { PmScheduler } from '../../components/scheduler';
import { confirm } from '../../confirm';
import { toast } from '../../toast';
import { downloadFile } from '../../utils/download';
import { type CalendarData, type CalendarEvent, loadEvents, upcoming, when } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, keepFocus, refs } from '../../utils/dom';
import { isRecord } from '../../utils/validate';
import { request } from '../../utils/request';

const DAY = 86_400_000;
/** The day so many days after another ("2026-12-26" and 1: "2026-12-27"). */
const addDays = (day: string, days: number) => new Date(Date.parse(day) + days * DAY).toISOString().slice(0, 10);

export function setup(root: HTMLElement, data: CalendarData): () => void {
  // The shell around the page: workspace switcher and command palette.
  const stopShell = setupShell(root);
  const off = new AbortController();
  const on = { signal: off.signal };
  const ref = refs(root);
  const scheduler = ref<PmScheduler>('scheduler');
  const region = ref<HTMLElement>('region');
  const dialog = ref<PmDialog>('event-dialog');
  const allDay = ref<PmSwitch>('ev-all-day');
  const tones = new Map(data.calendars.map((c) => [c.value, c.tone]));
  let events: CalendarEvent[] = data.events.map((e) => ({ ...e }));
  let shown = new Set(data.shown.split(',').filter(Boolean));
  let editing: CalendarEvent | undefined;
  let next = events.length + 1;

  /* ---- What is drawn: the scheduler, the upcoming list and the state of the region ---- */
  const render = () => {
    const visible = events.filter((e) => shown.has(e.calendar));
    scheduler.events = visible;
    const items = upcoming(visible, data.date).map((e) =>
      Object.assign(document.createElement('pm-list-item'), { interactive: true, heading: e.title, description: when(e), iconStart: 'clock', value: e.id }));
    ref<PmList>('upcoming').replaceChildren(...items);
    ref<HTMLElement>('upcoming-none').hidden = items.length > 0;
    if (region.dataset['state'] !== 'loading' && region.dataset['state'] !== 'error') region.dataset['state'] = shown.size ? 'ready' : 'empty';
  };
  ref<PmCheckboxGroup>('calendars').addEventListener('pm-change', (e) => { shown = new Set(e.detail.values); render(); }, on);

  /* ---- The event dialog: one form for a new event and for an existing one ---- */
  const title = ref<PmInput>('ev-title');
  const calendar = ref<PmSelect>('ev-calendar');
  const first = ref<PmDatePicker>('ev-date');
  const last = ref<PmDatePicker>('ev-until');
  const from = ref<PmTimePicker>('ev-start');
  const to = ref<PmTimePicker>('ev-end');
  const where = ref<PmInput>('ev-where');
  // The pickers are hidden, not their row: a layout class's display wins over the hidden attribute.
  const times = () => { from.hidden = allDay.checked; to.hidden = allDay.checked; };
  allDay.addEventListener('pm-change', times, on);
  // Another first day takes the last one along: the event lasts as many days as before.
  let days = 0;
  last.addEventListener('pm-change', () => { days = Math.max(0, (Date.parse(last.value) - Date.parse(first.value)) / DAY) || 0; }, on);
  first.addEventListener('pm-change', () => { if (first.value) last.value = addDays(first.value, days); }, on);
  // What was written for a new event that is not saved is there again in the next one.
  let draft: Partial<CalendarEvent> = {};
  let isNew = false;
  const open = (event: Partial<CalendarEvent> & { start: string; end: string }) => {
    if (isNew) draft = { title: title.value, calendar: calendar.value, where: where.value };
    isNew = !event.id;
    const written = isNew ? draft : event;
    editing = event.id ? events.find((e) => e.id === event.id) : undefined;
    dialog.setAttribute('heading', editing ? 'Edit event' : 'New event');
    const { start, end } = event;
    const fields = [[title, written.title ?? ''], [calendar, written.calendar ?? 'team'], [first, start.slice(0, 10)], [last, end.slice(0, 10)],
      [from, event.allDay ? '09:00' : start.slice(11, 16)], [to, event.allDay ? '10:00' : end.slice(11, 16)], [where, written.where ?? '']] as const;
    for (const [field, value] of fields) Object.assign(field, { value, error: '' });
    days = (Date.parse(last.value) - Date.parse(first.value)) / DAY;
    allDay.checked = !!event.allDay;
    times();
    ref<PmButton>('ev-delete').hidden = !editing;
    dialog.show();
  };
  const day = () => scheduler.date ?? data.date;
  scheduler.addEventListener('pm-slot-click', (e) => open(e.detail), on);
  scheduler.addEventListener('pm-event-click', (e) => { const id = e.detail.event.id; const ev = events.find((x) => x.id === id); if (ev) open(ev); }, on);
  ref<PmList>('upcoming').addEventListener('pm-select', (e) => {
    const ev = events.find((x) => x.id === (e instanceof CustomEvent && isRecord(e.detail) && typeof e.detail['value'] === 'string' ? e.detail['value'] : undefined));
    if (!ev) return;
    scheduler.date = ev.start.slice(0, 10);
    open(ev);
  }, on);

  const save = async () => {
    const whole = allDay.checked;
    title.error = title.value.trim() ? '' : 'Give the event a title.';
    first.error = first.value ? '' : 'Choose a day.';
    last.error = !last.value ? 'Choose a day.' : last.value < first.value ? 'The last day is before the first.' : '';
    from.error = whole || from.value ? '' : 'Choose a time.';
    to.error = whole ? '' : !to.value ? 'Choose a time.' : first.value === last.value && to.value <= from.value ? 'The event must end after it starts.' : '';
    const wrong = [title, first, last, from, to].find((field) => field.error);
    if (wrong) { wrong.focus(); return; }
    const source = calendar.value || 'team';
    const place = where.value.trim();
    const event: CalendarEvent = {
      id: editing?.id ?? `n${next++}`, title: title.value.trim(), calendar: source, tone: tones.get(source) ?? 'accent',
      start: `${first.value}T${whole ? '00:00' : from.value}`, end: `${last.value}T${whole ? '23:59' : to.value}`,
      ...(whole ? { allDay: true } : {}), ...(place ? { where: place } : {}),
    };
    const done = !editing ? 'added' : editing.start === event.start ? 'saved' : 'moved';
    events = editing ? events.map((e) => (e.id === event.id ? event : e)) : [...events, event];
    isNew = false; draft = {};
    shown.add(source);
    ref<PmCheckboxGroup>('calendars').value = [...shown].join(',');
    // The dialog gives the focus back to the event or the button that opened it. An event is drawn anew after that.
    await dialog.close();
    keepFocus(() => { scheduler.date = first.value; render(); });
    toast({ title: `${event.title} ${done}`, description: when(event), tone: 'success' });
  };
  ref<HTMLFormElement>('event-form').addEventListener('submit', (e) => { e.preventDefault(); void save(); }, on);

  /* ---- "Try again" asks for the events again ---- */
  const refresh = async () => {
    const answer = await request(loadEvents, { region, signal: off.signal });
    if (!answer.ok) return;
    events = answer.value;
    render();
  };

  /* ---- Export: the events shown, as an iCalendar file (RFC 5545) any calendar app opens ---- */
  const exportIcs = () => {
    const text = (value: string) => value.replace(/[\\;,]/g, '\\$&');
    const digits = (iso: string) => iso.replace(/[-:]/g, '');
    const stamp = (time: string | number) => `${digits(new Date(time).toISOString()).slice(0, 15)}Z`;
    // Whole days have no times, and end on the day after the last one.
    const span = (e: CalendarEvent) => (e.allDay
      ? [`DTSTART;VALUE=DATE:${digits(e.start.slice(0, 10))}`, `DTEND;VALUE=DATE:${digits(addDays(e.end.slice(0, 10), 1))}`]
      : [`DTSTART:${stamp(e.start)}`, `DTEND:${stamp(e.end)}`]);
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lumen//Calendar//EN', ...events.filter((e) => shown.has(e.calendar)).flatMap((e) => [
      'BEGIN:VEVENT', `UID:${e.id}@lumen.example`, `DTSTAMP:${stamp(Date.now())}`, ...span(e), `SUMMARY:${text(e.title)}`, ...(e.where ? [`LOCATION:${text(e.where)}`] : []), 'END:VEVENT']), 'END:VCALENDAR', ''];
    downloadFile('calendar.ics', lines.join('\r\n'), 'text/calendar');
  };

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    new: () => open({ start: `${day()}T09:00`, end: `${day()}T10:00` }),
    'close-event': () => void dialog.close(),
    'delete-event': async () => {
      const event = editing;
      if (!event) return;
      const ok = await confirm({ title: `Delete ${event.title}?`, description: `${when(event)}. This cannot be undone.`, confirmLabel: 'Delete', tone: 'danger' });
      if (!ok) return;
      events = events.filter((e) => e.id !== event.id);
      await dialog.close();
      keepFocus(render);
      toast({ title: `${event.title} deleted` });
    },
    'show-all': () => { shown = new Set(data.calendars.map((c) => c.value)); ref<PmCheckboxGroup>('calendars').value = [...shown].join(','); render(); },
    refresh,
    export: exportIcs,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) keepFocus(() => run());
  }, on);

  render();
  return () => { off.abort(); stopShell(); };
}
