import { parseDateKey } from './date';
import { HabitSchedule } from './types';

export const ALL_DAYS: HabitSchedule = [0, 1, 2, 3, 4, 5, 6];
export const WEEKDAYS: HabitSchedule = [1, 2, 3, 4, 5];
export const WEEKENDS: HabitSchedule = [0, 6];

export const DAY_LABELS_SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
export const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'] as const;

export function normalizeSchedule(days?: HabitSchedule): HabitSchedule {
  if (!days || days.length === 0) return ALL_DAYS;
  const unique = Array.from(new Set(days.filter(d => d >= 0 && d <= 6))).sort((a, b) => a - b);
  return unique.length === 0 ? ALL_DAYS : unique;
}

export function isHabitScheduledOnDate(schedule: HabitSchedule | undefined, dateStr: string): boolean {
  const normalized = normalizeSchedule(schedule);
  if (normalized.length === 7) return true;
  const dayIndex = parseDateKey(dateStr).getDay();
  return normalized.includes(dayIndex);
}

export function formatScheduleLabel(schedule?: HabitSchedule): string {
  const normalized = normalizeSchedule(schedule);
  if (normalized.length === 7) return 'Daily';
  if (
    normalized.length === 5 &&
    WEEKDAYS.every((d, i) => normalized[i] === d)
  ) {
    return 'Weekdays';
  }
  if (
    normalized.length === 2 &&
    WEEKENDS.every((d, i) => normalized[i] === d)
  ) {
    return 'Weekends';
  }
  return normalized.map(d => DAY_LABELS_SHORT[d]).join(', ');
}
