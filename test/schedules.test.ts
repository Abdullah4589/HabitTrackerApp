import {
  ALL_DAYS,
  WEEKDAYS,
  WEEKENDS,
  formatScheduleLabel,
  isHabitScheduledOnDate,
  normalizeSchedule,
} from '../src/schedules';
import { useStore } from '../src/store';

jest.mock('@react-native-async-storage/async-storage', () => ({
  getItem: jest.fn().mockResolvedValue(null),
  setItem: jest.fn().mockResolvedValue(undefined),
  removeItem: jest.fn().mockResolvedValue(undefined),
}));

jest.mock('../src/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn().mockResolvedValue({ data: { session: null } }),
    },
    functions: { invoke: jest.fn() },
  },
}));

describe('schedule helpers', () => {
  it('treats undefined or empty schedules as daily', () => {
    expect(normalizeSchedule(undefined)).toEqual(ALL_DAYS);
    expect(normalizeSchedule([])).toEqual(ALL_DAYS);
    expect(formatScheduleLabel(undefined)).toBe('Daily');
    expect(isHabitScheduledOnDate(undefined, '2026-12-23')).toBe(true);
  });

  it('formats presets and custom day lists', () => {
    expect(formatScheduleLabel(WEEKDAYS)).toBe('Weekdays');
    expect(formatScheduleLabel(WEEKENDS)).toBe('Weekends');
    expect(formatScheduleLabel([5, 1, 3, 1])).toBe('Mon, Wed, Fri');
  });

  it('matches local weekday correctly for a given YYYY-MM-DD', () => {
    // 2026-12-23 is a Wednesday (day 3); 2026-12-26 is Saturday (day 6)
    expect(isHabitScheduledOnDate(WEEKDAYS, '2026-12-23')).toBe(true);
    expect(isHabitScheduledOnDate(WEEKENDS, '2026-12-23')).toBe(false);
    expect(isHabitScheduledOnDate(WEEKENDS, '2026-12-26')).toBe(true);
    expect(isHabitScheduledOnDate([1, 3, 5], '2026-12-23')).toBe(true);
    expect(isHabitScheduledOnDate([2, 4], '2026-12-23')).toBe(false);
  });
});

describe('store theme, routine, and schedule actions', () => {
  beforeEach(() => {
    useStore.getState().clearUserData();
    useStore.getState().setThemeMode('dark');
  });

  it('cycles theme mode across dark, system, and light', () => {
    expect(useStore.getState().themeMode).toBe('dark');
    useStore.getState().toggleThemeMode();
    expect(useStore.getState().themeMode).toBe('system');
    useStore.getState().toggleThemeMode();
    expect(useStore.getState().themeMode).toBe('light');
    useStore.getState().toggleThemeMode();
    expect(useStore.getState().themeMode).toBe('dark');
  });

  it('stores routine and schedule and cleans them up on deleteHabit', () => {
    useStore.getState().addHabit({
      name: 'Strength Workout',
      icon: '💪',
      color: '#C4F82A',
      type: 'daily',
      targetCount: 1,
    });
    const habitId = useStore.getState().habits[0].id;

    useStore.getState().setHabitRoutine(habitId, 'morning');
    useStore.getState().setHabitSchedule(habitId, [1, 3, 5]);

    expect(useStore.getState().habitRoutines[habitId]).toBe('morning');
    expect(useStore.getState().habitSchedules[habitId]).toEqual([1, 3, 5]);

    useStore.getState().deleteHabit(habitId);
    expect(useStore.getState().habitRoutines[habitId]).toBeUndefined();
    expect(useStore.getState().habitSchedules[habitId]).toBeUndefined();
  });
});
