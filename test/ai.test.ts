// Unit tests for the pure stat-computation logic in src/ai.ts.
// supabase.ts is mocked out because it isn't exercised by buildHabitStats
// and would otherwise throw at import time without real project credentials.
jest.mock('../src/supabase', () => ({ supabase: {} }));

import { buildHabitStats } from '../src/ai';
import { Habit, HabitLog } from '../src/types';
import { dateKey } from '../src/date';

// Derive fixture dates with the same helper the code uses. Deriving them from
// toISOString() here instead would make the fixtures UTC while the code is
// local, so the suite would pass or fail depending on the hour it ran — which
// is exactly how these helpers broke the CI matrix at UTC+14.
function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return dateKey(d);
}

function makeHabit(overrides: Partial<Habit> = {}): Habit {
  return {
    id: 'h1',
    name: 'Meditate',
    icon: '🧘',
    color: '#000',
    type: 'daily',
    targetCount: 1,
    createdAt: daysAgo(60),
    ...overrides,
  };
}

function completedLog(habitId: string, date: string, overrides: Partial<HabitLog> = {}): HabitLog {
  return {
    id: `${habitId}-${date}`,
    habitId,
    date,
    completedCount: 1,
    fullyCompletedAt: `${date}T12:00:00.000Z`,
    ...overrides,
  };
}

describe('buildHabitStats', () => {
  test('empty habit list returns empty stats and zeroed averages', () => {
    const result = buildHabitStats([], []);
    expect(result).toEqual({ stats: [], overallAvg7: 0, overallAvg30: 0 });
  });

  test('habit with zero logs has zeroed streaks and percentages', () => {
    const habit = makeHabit();
    const { stats } = buildHabitStats([habit], []);
    expect(stats[0]).toMatchObject({
      currentStreak: 0,
      bestStreak: 0,
      completedLast7: 0,
      last7Days: 0,
      completedLast30: 0,
      last30Days: 0,
    });
  });

  test('a single completion today yields a current streak of 1', () => {
    const habit = makeHabit();
    const logs = [completedLog('h1', daysAgo(0))];
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].currentStreak).toBe(1);
    expect(stats[0].bestStreak).toBe(1);
    expect(stats[0].completedLast7).toBe(1);
    expect(stats[0].last7Days).toBe(14); // round(1/7 * 100)
  });

  test('consecutive completions today and yesterday extend the current streak', () => {
    const habit = makeHabit();
    const logs = [completedLog('h1', daysAgo(0)), completedLog('h1', daysAgo(1))];
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].currentStreak).toBe(2);
    expect(stats[0].bestStreak).toBe(2);
  });

  test('a gap breaks the current streak but historical best streak survives', () => {
    const habit = makeHabit();
    // consecutive run 10,9,8 days ago (length 3), then nothing until today (isolated)
    const logs = [
      completedLog('h1', daysAgo(10)),
      completedLog('h1', daysAgo(9)),
      completedLog('h1', daysAgo(8)),
      completedLog('h1', daysAgo(0)),
    ];
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].currentStreak).toBe(1); // only today counts; yesterday is missing
    expect(stats[0].bestStreak).toBe(3); // the 10/9/8-days-ago run
  });

  test('missing yesterday with completion two days ago does not count toward current streak', () => {
    const habit = makeHabit();
    const logs = [completedLog('h1', daysAgo(2))]; // no today, no yesterday
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].currentStreak).toBe(0);
    expect(stats[0].bestStreak).toBe(1);
  });

  test('an in-progress (not fully completed) log does not count as a completion', () => {
    const habit = makeHabit({ type: 'volume', targetCount: 5 });
    const logs: HabitLog[] = [
      { id: 'l1', habitId: 'h1', date: daysAgo(0), completedCount: 2, fullyCompletedAt: undefined },
    ];
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].currentStreak).toBe(0);
    expect(stats[0].completedLast7).toBe(0);
  });

  test('logs belonging to a different habit are excluded from this habit\'s stats', () => {
    const habit = makeHabit({ id: 'h1' });
    const logs = [completedLog('h2', daysAgo(0)), completedLog('h2', daysAgo(1))];
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].currentStreak).toBe(0);
    expect(stats[0].completedLast7).toBe(0);
  });

  test('a duplicate log for the same habit/date is only counted once (Set de-dupes dates)', () => {
    const habit = makeHabit();
    const logs = [
      completedLog('h1', daysAgo(0), { id: 'a' }),
      completedLog('h1', daysAgo(0), { id: 'b' }), // same date, different row id
    ];
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].currentStreak).toBe(1);
    expect(stats[0].completedLast7).toBe(1);
  });

  test('a completion 6 days ago is included in the exact 7-day window, and 7 days ago is excluded', () => {
    const habit = makeHabit();
    const within = buildHabitStats([habit], [completedLog('h1', daysAgo(6))]);
    expect(within.stats[0].completedLast7).toBe(1);

    const outside = buildHabitStats([habit], [completedLog('h1', daysAgo(7))]);
    expect(outside.stats[0].completedLast7).toBe(0);
    expect(outside.stats[0].completedLast30).toBe(1);
  });

  test('completing every day in the last 10 days caps completedLast7 at 7 (100%, never 114%)', () => {
    const habit = makeHabit();
    const logs = Array.from({ length: 10 }, (_, i) => completedLog('h1', daysAgo(i)));
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].completedLast7).toBe(7);
    expect(stats[0].last7Days).toBe(100);
  });

  test('future-dated logs are excluded from the trailing 7-day and 30-day windows', () => {
    const habit = makeHabit();
    const future = daysAgo(-2);
    const { stats } = buildHabitStats([habit], [completedLog('h1', future)]);
    expect(stats[0].completedLast7).toBe(0);
    expect(stats[0].completedLast30).toBe(0);
  });

  test('a completion 8 days ago falls outside the 7-day window', () => {
    const habit = makeHabit();
    const logs = [completedLog('h1', daysAgo(8))];
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].completedLast7).toBe(0);
    expect(stats[0].completedLast30).toBe(1);
  });

  test('a completion 31 days ago falls outside the 30-day window', () => {
    const habit = makeHabit();
    const logs = [completedLog('h1', daysAgo(31))];
    const { stats } = buildHabitStats([habit], logs);
    expect(stats[0].completedLast30).toBe(0);
  });

  test('overallAvg7/30 average each habit\'s percentage, not raw completion counts', () => {
    const habitA = makeHabit({ id: 'a' });
    const habitB = makeHabit({ id: 'b' });
    // A: 7/7 last-7-days completions -> 100%; B: 0/7 -> 0%. Average should be 50, not skewed by counts.
    const logs: HabitLog[] = [];
    for (let i = 0; i < 7; i++) logs.push(completedLog('a', daysAgo(i), { id: `a-${i}` }));
    const { stats, overallAvg7 } = buildHabitStats([habitA, habitB], logs);
    expect(stats[0].last7Days).toBe(100);
    expect(stats[1].last7Days).toBe(0);
    expect(overallAvg7).toBe(50);
  });

  test('stats preserve per-habit name and icon for prompt interpolation downstream', () => {
    const habit = makeHabit({ name: 'Read', icon: '📖' });
    const { stats } = buildHabitStats([habit], []);
    expect(stats[0].name).toBe('Read');
    expect(stats[0].icon).toBe('📖');
  });
});
