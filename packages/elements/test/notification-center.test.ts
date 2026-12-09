import { describe, expect, test } from 'bun:test';
import { groupByDay, timeLabel, timeOf, unreadCount } from '../src/notification-center/logic';

const now = new Date(2026, 11, 9, 15, 0);
const at = (d: number, h = 9) => new Date(2026, 11, d, h, 30).toISOString();

describe('notification center: grouping', () => {
  test('newest first, one group per day, labelled by how far back', () => {
    const groups = groupByDay([
      { id: 'a', title: 'A', time: at(9, 8) },
      { id: 'b', title: 'B', time: at(8) },
      { id: 'c', title: 'C', time: at(9, 14) },
      { id: 'd', title: 'D', time: at(5) },
      { id: 'e', title: 'E', time: at(1) },
      { id: 'f', title: 'F', time: new Date(2025, 5, 3).getTime() },
      { id: 'g', title: 'G' },
    ], { now, locale: 'en-GB' });
    expect(groups.map((g) => [g.label, g.items.map((i) => i.id).join('')])).toEqual([
      ['Today', 'ca'], ['Yesterday', 'b'], ['Saturday', 'd'], ['1 December', 'e'], ['3 June 2025', 'f'], ['Earlier', 'g'],
    ]);
    expect(groups[3]!.key).toBe('2026-12-01');
  });

  test('labels come from the strings, dates from the locale', () => {
    const groups = groupByDay([{ id: 'a', title: 'A', time: at(9) }, { id: 'b', title: 'B', time: at(1) }], { now, locale: 'de-DE', strings: { today: 'Heute' } });
    expect(groups.map((g) => g.label)).toEqual(['Heute', '1. Dezember']);
  });

  test('times that are not dates go to the end; the order of equal times is kept', () => {
    expect(timeOf({ time: 'not a date' })).toBeUndefined();
    expect(timeOf({ time: '' })).toBeUndefined();
    const groups = groupByDay([{ id: 'x', title: 'X', time: 'nonsense' }, { id: 'a', title: 'A', time: at(9) }, { id: 'b', title: 'B', time: at(9) }], { now });
    expect(groups.flatMap((g) => g.items.map((i) => i.id))).toEqual(['a', 'b', 'x']);
  });

  test('unread count and time of day', () => {
    expect(unreadCount([{ id: 'a', title: 'A' }, { id: 'b', title: 'B', read: true }, { id: 'c', title: 'C', read: false }])).toBe(2);
    expect(timeLabel({ time: at(9, 9) }, 'en-GB')).toBe('09:30');
    expect(timeLabel({}, 'en-GB')).toBe('');
    // A tag Intl cannot read falls back to the browser's language instead of throwing.
    expect(timeLabel({ time: at(9, 9) }, 'not a locale!')).toMatch(/9.?30/);
  });
});
