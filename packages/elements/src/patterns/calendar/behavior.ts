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
import { type CalendarData, type CalendarEvent, upcoming, when } from './data';
import { setup as setupShell } from '../app-shell/behavior';
import { closestTarget, refs } from '../../utils/dom';
import { isRecord } from '../../utils/validate';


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
  let timer: ReturnType<typeof setTimeout> | undefined;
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
  // The pickers are hidden, not their row: a layout class's display wins over the hidden attribute.
  const times = () => { for (const name of ['ev-start', 'ev-end']) ref<HTMLElement>(name).hidden = allDay.checked; };
  allDay.addEventListener('pm-change', times, on);
  const open = (event: Partial<CalendarEvent> & { start: string; end: string }) => {
    editing = event.id ? events.find((e) => e.id === event.id) : undefined;
    dialog.setAttribute('heading', editing ? 'Edit event' : 'New event');
    const start = String(event.start);
    const end = String(event.end);
    const fields: [string, string][] = [['ev-title', event.title ?? ''], ['ev-calendar', event.calendar ?? 'team'], ['ev-date', start.slice(0, 10)],
      ['ev-start', event.allDay ? '09:00' : start.slice(11, 16)], ['ev-end', event.allDay ? '10:00' : end.slice(11, 16)], ['ev-where', event.where ?? '']];
    for (const [name, value] of fields) { const f = ref<PmInput | PmSelect | PmDatePicker | PmTimePicker>(name); f.value = value; f.error = ''; }
    allDay.checked = !!event.allDay;
    times();
    ref<PmButton>('ev-delete').hidden = !editing;
    dialog.show();
  };
  const day = () => scheduler.date ?? data.date;
  scheduler.addEventListener('pm-slot-click', (e) => open(e.detail), on);
  scheduler.addEventListener('pm-event-click', (e) => { const id = e.detail.event.id; const ev = events.find((x) => x.id === id); if (ev) open({ ...ev, start: String(ev.start), end: String(ev.end) }); }, on);
  ref<PmList>('upcoming').addEventListener('pm-select', (e) => {
    const ev = events.find((x) => x.id === (e instanceof CustomEvent && isRecord(e.detail) && typeof e.detail['value'] === 'string' ? e.detail['value'] : undefined));
    if (!ev) return;
    scheduler.date = String(ev.start).slice(0, 10);
    open({ ...ev, start: String(ev.start), end: String(ev.end) });
  }, on);

  const save = () => {
    const title = ref<PmInput>('ev-title').value.trim();
    const date = ref<PmDatePicker>('ev-date').value;
    const [start, end] = [ref<PmTimePicker>('ev-start').value, ref<PmTimePicker>('ev-end').value];
    ref<PmInput>('ev-title').error = title ? '' : 'Give the event a title.';
    ref<PmDatePicker>('ev-date').error = date ? '' : 'Choose a day.';
    ref<PmTimePicker>('ev-end').error = allDay.checked || !start || !end || end > start ? '' : 'The event must end after it starts.';
    if (!title || !date || ref<PmTimePicker>('ev-end').error) return;
    const calendar = ref<PmSelect>('ev-calendar').value || 'team';
    const where = ref<PmInput>('ev-where').value.trim();
    const event: CalendarEvent = {
      id: editing?.id ?? `n${next++}`, title, calendar, tone: tones.get(calendar) ?? 'accent',
      start: allDay.checked ? `${date}T00:00` : `${date}T${start}`, end: allDay.checked ? `${date}T23:59` : `${date}T${end}`,
      ...(allDay.checked ? { allDay: true } : {}), ...(where ? { where } : {}),
    };
    const moved = editing && String(editing.start) !== event.start;
    events = editing ? events.map((e) => (e.id === event.id ? event : e)) : [...events, event];
    shown.add(calendar);
    ref<PmCheckboxGroup>('calendars').value = [...shown].join(',');
    scheduler.date = date;
    void dialog.close();
    render();
    toast({ title: editing ? (moved ? `${title} moved` : `${title} saved`) : `${title} added`, description: when(event), tone: 'success' });
  };
  ref<HTMLFormElement>('event-form').addEventListener('submit', (e) => { e.preventDefault(); save(); }, on);

  /* ---- Loading and error states: "Try again" shows the skeleton, then the calendar ---- */
  const refresh = () => {
    region.dataset['state'] = 'loading';
    clearTimeout(timer);
    timer = setTimeout(() => { region.dataset['state'] = 'ready'; render(); }, 700);
  };

  /* ---- Export: the events shown, as an iCalendar file any calendar app opens ---- */
  const exportIcs = () => {
    const stamp = (iso: string) => iso.replace(/[-:]/g, '').slice(0, 13).padEnd(13, '0').concat('00');
    const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Lumen//Calendar//EN', ...events.filter((e) => shown.has(e.calendar)).flatMap((e) => [
      'BEGIN:VEVENT', `UID:${e.id}@lumen.example`, `SUMMARY:${e.title}`, `DTSTART:${stamp(String(e.start))}`, `DTEND:${stamp(String(e.end))}`, ...(e.where ? [`LOCATION:${e.where}`] : []), 'END:VEVENT']), 'END:VCALENDAR'];
    downloadFile('calendar.ics', lines.join('\r\n'), 'text/calendar');
  };

  /* ---- Buttons ---- */
  const actions: Record<string, () => void | Promise<void>> = {
    new: () => open({ start: `${day()}T09:00`, end: `${day()}T10:00` }),
    'save-event': save,
    'close-event': () => void dialog.close(),
    'delete-event': async () => {
      const event = editing;
      if (!event) return;
      const ok = await confirm({ title: `Delete ${event.title}?`, description: `${when(event, true)}. Everyone invited is told.`, confirmLabel: 'Delete', tone: 'danger' });
      if (!ok) return;
      events = events.filter((e) => e.id !== event.id);
      void dialog.close();
      render();
      toast({ title: `${event.title} deleted` });
    },
    'show-all': () => { shown = new Set(data.calendars.map((c) => c.value)); ref<PmCheckboxGroup>('calendars').value = [...shown].join(','); render(); },
    refresh,
    export: exportIcs,
  };
  root.addEventListener('click', (e) => {
    const button = closestTarget<HTMLElement>(e, '[data-action]');
    const run = button && actions[button.dataset['action'] ?? ''];
    if (run) void run();
  }, on);

  render();
  return () => { off.abort(); clearTimeout(timer); stopShell(); };
}
