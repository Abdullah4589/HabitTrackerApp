// Timezone-boundary tests for src/date.ts.
//
// These are the regression tests for the UTC day-boundary bug: date keys used
// to come from `toISOString().split('T')[0]`, which rolls the day over at UTC
// midnight rather than local midnight. Run the suite under several TZ values
// (see `npm run test:unit:tz`) — every assertion here must hold in all of them.

import { dateKey, todayKey, parseDateKey, addDays } from '../src/date';

describe('dateKey', () => {
  test('uses the local calendar date, not the UTC one', () => {
    // 2am local on 5 Jan. At any positive UTC offset this instant is still
    // 4 Jan in UTC, which is exactly what the old implementation returned.
    expect(dateKey(new Date(2026, 0, 5, 2, 0, 0))).toBe('2026-01-05');
  });

  test('late evening still belongs to the same local day', () => {
    // 11:30pm local on 5 Jan. At any negative UTC offset this is already
    // 6 Jan in UTC — the same bug in the other direction.
    expect(dateKey(new Date(2026, 0, 5, 23, 30, 0))).toBe('2026-01-05');
  });

  test('pads single-digit months and days', () => {
    expect(dateKey(new Date(2026, 2, 7, 12, 0, 0))).toBe('2026-03-07');
  });

  test('one minute before local midnight and one minute after are different days', () => {
    const before = dateKey(new Date(2026, 0, 5, 23, 59, 0));
    const after = dateKey(new Date(2026, 0, 6, 0, 1, 0));
    expect(before).toBe('2026-01-05');
    expect(after).toBe('2026-01-06');
  });

  test('handles a leap day', () => {
    expect(dateKey(new Date(2028, 1, 29, 3, 0, 0))).toBe('2028-02-29');
  });

  test('agrees with the local getters for a range of hours', () => {
    for (let hour = 0; hour < 24; hour++) {
      const d = new Date(2026, 6, 15, hour, 30, 0);
      const expected = `2026-07-${String(d.getDate()).padStart(2, '0')}`;
      expect(dateKey(d)).toBe(expected);
    }
  });
});

describe('todayKey', () => {
  test('matches the device local date', () => {
    const now = new Date();
    const expected = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
    expect(todayKey()).toBe(expected);
  });

  test('is a well-formed date key', () => {
    expect(todayKey()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('parseDateKey', () => {
  test('returns local midnight, not UTC midnight', () => {
    const d = parseDateKey('2026-01-05');
    expect(d.getFullYear()).toBe(2026);
    expect(d.getMonth()).toBe(0);
    expect(d.getDate()).toBe(5);
    expect(d.getHours()).toBe(0);
  });

  test('round-trips with dateKey', () => {
    for (const key of ['2026-01-01', '2026-06-15', '2026-12-31', '2028-02-29']) {
      expect(dateKey(parseDateKey(key))).toBe(key);
    }
  });

  test('does not shift the day the way `new Date(key)` can', () => {
    // `new Date('2026-01-05')` is UTC midnight, which is 4 Jan for any negative
    // offset. parseDateKey must stay on 5 Jan everywhere.
    expect(parseDateKey('2026-01-05').getDate()).toBe(5);
  });
});

describe('addDays', () => {
  test('moves forward and backward', () => {
    expect(addDays('2026-01-05', 1)).toBe('2026-01-06');
    expect(addDays('2026-01-05', -1)).toBe('2026-01-04');
    expect(addDays('2026-01-05', 0)).toBe('2026-01-05');
  });

  test('crosses month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
  });

  test('handles February in a leap year', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2028-02-29', 1)).toBe('2028-03-01');
  });

  test('stepping 365 times forward lands exactly one year later', () => {
    let key = '2026-01-01';
    for (let i = 0; i < 365; i++) key = addDays(key, 1);
    expect(key).toBe('2027-01-01');
  });

  test('never produces a malformed key across a DST transition', () => {
    // US DST starts 8 Mar 2026 and ends 1 Nov 2026; Europe shifts in Mar/Oct.
    // Local-midnight arithmetic must still yield consecutive calendar days.
    for (const start of ['2026-03-07', '2026-03-08', '2026-10-31', '2026-11-01']) {
      expect(addDays(start, 1)).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(addDays(addDays(start, 1), -1)).toBe(start);
    }
  });
});
