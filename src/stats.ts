import { Habit, HabitLog } from './types';
import { addDays, dateKey, todayKey } from './date';

/**
 * Pre-indexed view of habit logs for O(1) lookups across screens and selectors.
 * Build once per `logs` reference (e.g. via `useMemo`) instead of scanning the
 * full log array inside render loops.
 */
export interface LogIndex {
  /** Completed local date keys (`YYYY-MM-DD`) per habitId. */
  completedByHabit: Map<string, Set<string>>;
  /** Lookup map keyed by `${habitId}::${date}` for any log (partial or complete). */
  byHabitAndDate: Map<string, HabitLog>;
}

const MS_PER_DAY = 86_400_000;

export function logCompositeKey(habitId: string, date: string): string {
  return `${habitId}::${date}`;
}

/** Build an O(1) lookup index over `logs` in a single O(L) pass. */
export function buildLogIndex(logs: HabitLog[]): LogIndex {
  const completedByHabit = new Map<string, Set<string>>();
  const byHabitAndDate = new Map<string, HabitLog>();

  for (let i = 0; i < logs.length; i++) {
    const log = logs[i];
    const key = logCompositeKey(log.habitId, log.date);
    const existing = byHabitAndDate.get(key);
    // Prefer a fully completed row or the one with the higher completedCount
    if (
      !existing ||
      (!existing.fullyCompletedAt && log.fullyCompletedAt) ||
      log.completedCount > existing.completedCount
    ) {
      byHabitAndDate.set(key, log);
    }

    if (log.fullyCompletedAt) {
      let dates = completedByHabit.get(log.habitId);
      if (!dates) {
        dates = new Set<string>();
        completedByHabit.set(log.habitId, dates);
      }
      dates.add(log.date);
    }
  }

  return { completedByHabit, byHabitAndDate };
}

/** Current consecutive completed days ending on `referenceDate` (defaults to today). */
export function computeStreakFromSet(
  completedDates: Set<string> | undefined,
  referenceDate: string = todayKey(),
): number {
  if (!completedDates || completedDates.size === 0) return 0;
  let streak = 0;
  let cursor = referenceDate;
  while (completedDates.has(cursor)) {
    streak++;
    cursor = addDays(cursor, -1);
  }
  return streak;
}

/** Longest historical consecutive run of completed days. */
export function computeBestStreakFromSet(
  completedDates: Set<string> | undefined,
): number {
  if (!completedDates || completedDates.size === 0) return 0;
  const dates = Array.from(completedDates).sort();
  let best = 0;
  let current = 0;
  for (let i = 0; i < dates.length; i++) {
    if (i === 0) {
      current = 1;
    } else {
      // Intentionally parsed as UTC midnight (not via parseDateKey): the gap
      // between two consecutive local midnights is 23h or 25h across a DST
      // change, which would make `diff === 1` fail. UTC days are always 24h.
      const diff =
        (new Date(dates[i]).getTime() - new Date(dates[i - 1]).getTime()) / MS_PER_DAY;
      current = diff === 1 ? current + 1 : 1;
    }
    if (current > best) best = current;
  }
  return best;
}

/**
 * Count distinct completed days in the exact trailing `days`-day window
 * ending on `referenceDate` (inclusive).
 *
 * For `days = 7`, the window is `[today - 6 days, today]` — exactly 7 calendar
 * days, so completion rate can never exceed 100%. Future-dated logs are excluded.
 */
export function countCompletedDaysInWindow(
  completedDates: Set<string> | undefined,
  days: number,
  referenceDate: string = todayKey(),
): number {
  if (!completedDates || completedDates.size === 0 || days <= 0) return 0;
  const startKey = addDays(referenceDate, -(days - 1));
  let count = 0;
  for (const date of completedDates) {
    if (date >= startKey && date <= referenceDate) {
      count++;
    }
  }
  return count;
}

/** Generate `weeks * 7` booleans ordered oldest -> newest ending today. */
export function computeConsistencyFromSet(
  completedDates: Set<string> | undefined,
  weeks: number,
  referenceDate: string = todayKey(),
): boolean[] {
  const totalDays = weeks * 7;
  const result = new Array<boolean>(totalDays);
  if (!completedDates || completedDates.size === 0) {
    result.fill(false);
    return result;
  }
  for (let i = 0; i < totalDays; i++) {
    const key = addDays(referenceDate, -(totalDays - 1 - i));
    result[i] = completedDates.has(key);
  }
  return result;
}

/** Build the last `count` local date keys ending today, oldest -> newest. */
export function recentDateKeys(count: number, referenceDate: string = todayKey()): string[] {
  const keys = new Array<string>(count);
  for (let i = 0; i < count; i++) {
    keys[i] = addDays(referenceDate, -(count - 1 - i));
  }
  return keys;
}

/** Average completion percentage over the last `days` days across all habits. */
export function computeAverageCompletion(
  habits: Habit[],
  index: LogIndex,
  days: number,
  referenceDate: string = todayKey(),
): number {
  if (habits.length === 0 || days <= 0) return 0;
  let totalCompleted = 0;
  for (let i = 0; i < habits.length; i++) {
    const dates = index.completedByHabit.get(habits[i].id);
    totalCompleted += countCompletedDaysInWindow(dates, days, referenceDate);
  }
  return Math.round((totalCompleted / (habits.length * days)) * 100);
}

/** Convenience wrappers operating directly on raw `HabitLog[]`. */
export function computeStreak(logs: HabitLog[], habitId: string): number {
  const completedDates = new Set<string>();
  for (let i = 0; i < logs.length; i++) {
    const l = logs[i];
    if (l.habitId === habitId && l.fullyCompletedAt) completedDates.add(l.date);
  }
  return computeStreakFromSet(completedDates);
}

export function computeBestStreak(logs: HabitLog[], habitId: string): number {
  const completedDates = new Set<string>();
  for (let i = 0; i < logs.length; i++) {
    const l = logs[i];
    if (l.habitId === habitId && l.fullyCompletedAt) completedDates.add(l.date);
  }
  return computeBestStreakFromSet(completedDates);
}

export function countCompletedDays(logs: HabitLog[], habitId: string, days: number): number {
  const cutoff = new Date();
  cutoff.setDate(cutoff.getDate() - (days - 1));
  const startKey = dateKey(cutoff);
  const endKey = todayKey();
  const completed = new Set<string>();
  for (let i = 0; i < logs.length; i++) {
    const l = logs[i];
    if (l.habitId === habitId && l.fullyCompletedAt && l.date >= startKey && l.date <= endKey) {
      completed.add(l.date);
    }
  }
  return completed.size;
}
