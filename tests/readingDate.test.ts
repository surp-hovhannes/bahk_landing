import { expect, test } from 'vitest';
import { formatReadingDate, getTodayInPacific, isReadingDate, readingCalendar } from '../src/lib/readingDate';

test('Pacific day rollover and calendar arithmetic are independent of server time', () => {
  expect(getTodayInPacific(new Date('2026-03-09T06:59:59Z'))).toBe('2026-03-08');
  expect(getTodayInPacific(new Date('2026-03-09T07:00:00Z'))).toBe('2026-03-09');
  expect(getTodayInPacific(new Date('2026-11-02T07:30:00Z'))).toBe('2026-11-01');
  expect(readingCalendar('2026-03-01').max).toBe('2026-03-15');
  expect(readingCalendar('2026-12-28').max).toBe('2027-01-11');
  expect(formatReadingDate('2024-02-29')).toBe('February 29, 2024');
});

test('the picker and adjacent navigation use the same inclusive limits', () => {
  const calendar = readingCalendar('2026-11-01');
  expect(calendar.adjacent(calendar.min)).toEqual({ previous: undefined, next: '2024-01-02' });
  expect(calendar.adjacent(calendar.max)).toEqual({ previous: '2026-11-14', next: undefined });
  expect(calendar.adjacent('2024-02-29')).toEqual({ previous: '2024-02-28', next: '2024-03-01' });
  for (const date of ['2023-12-31', '2026-11-16', 'invalid', '2026-02-29']) {
    expect(calendar.includes(date)).toBe(false);
    expect(calendar.adjacent(date)).toEqual({});
  }
  for (const date of ['2025-02-29', '2026-4-1', '2026-04-31', '2026-02-01?other']) {
    expect(isReadingDate(date)).toBe(false);
  }
});
