export const MAX_HABITS = 15;

export type HabitCategory =
  | 'wellness'
  | 'fitness'
  | 'mind'
  | 'growth'
  | 'routine'
  | 'other';

export const HABIT_CATEGORIES: { key: HabitCategory; label: string; emoji: string; color: string }[] = [
  { key: 'wellness', label: 'Wellness', emoji: '🌿', color: '#1F6F54' },
  { key: 'fitness', label: 'Fitness', emoji: '💪', color: '#C86D44' },
  { key: 'mind', label: 'Mind', emoji: '🧘', color: '#6E5CA8' },
  { key: 'growth', label: 'Growth', emoji: '📚', color: '#2E74B5' },
  { key: 'routine', label: 'Routine', emoji: '☀️', color: '#C47A19' },
  { key: 'other', label: 'Other', emoji: '✨', color: '#B85368' },
];

export type TimeOfDay = 'morning' | 'afternoon' | 'evening' | 'anytime';

export const TIME_OF_DAY_OPTIONS: { key: TimeOfDay; label: string; subtitle: string }[] = [
  { key: 'morning', label: 'Morning', subtitle: 'Start strong' },
  { key: 'afternoon', label: 'Afternoon', subtitle: 'Midday momentum' },
  { key: 'evening', label: 'Evening', subtitle: 'Wind down' },
  { key: 'anytime', label: 'Anytime', subtitle: 'Flexible' },
];

/** Weekday indices 0 (Sun) through 6 (Sat). Empty/undefined or all 7 = Every day. */
export type HabitSchedule = number[];

export interface HabitTemplate {
  id: string;
  name: string;
  icon: string;
  color: string;
  category: HabitCategory;
  routine: TimeOfDay;
  type: 'daily' | 'volume';
  targetCount: number;
  schedule: HabitSchedule;
}

export const HABIT_TEMPLATES: HabitTemplate[] = [
  {
    id: 'tpl-water',
    name: 'Hydrate',
    icon: '💧',
    color: '#2E74B5',
    category: 'wellness',
    routine: 'anytime',
    type: 'volume',
    targetCount: 8,
    schedule: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'tpl-deep-work',
    name: 'Deep Work Session',
    icon: '💻',
    color: '#6E5CA8',
    category: 'growth',
    routine: 'morning',
    type: 'daily',
    targetCount: 1,
    schedule: [1, 2, 3, 4, 5],
  },
  {
    id: 'tpl-workout',
    name: 'Strength Workout',
    icon: '💪',
    color: '#C86D44',
    category: 'fitness',
    routine: 'morning',
    type: 'daily',
    targetCount: 1,
    schedule: [1, 3, 5],
  },
  {
    id: 'tpl-read',
    name: 'Read 20 Pages',
    icon: '📖',
    color: '#1F6F54',
    category: 'growth',
    routine: 'evening',
    type: 'daily',
    targetCount: 1,
    schedule: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'tpl-meditate',
    name: 'Mindful Breathing',
    icon: '🧘',
    color: '#6E5CA8',
    category: 'mind',
    routine: 'morning',
    type: 'daily',
    targetCount: 1,
    schedule: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'tpl-walk',
    name: 'Afternoon Walk',
    icon: '🚶',
    color: '#C47A19',
    category: 'fitness',
    routine: 'afternoon',
    type: 'daily',
    targetCount: 1,
    schedule: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'tpl-journal',
    name: 'Evening Journal',
    icon: '✍️',
    color: '#B85368',
    category: 'mind',
    routine: 'evening',
    type: 'daily',
    targetCount: 1,
    schedule: [0, 1, 2, 3, 4, 5, 6],
  },
  {
    id: 'tpl-no-screens',
    name: 'Screens Off by 10:30',
    icon: '😴',
    color: '#2E74B5',
    category: 'routine',
    routine: 'evening',
    type: 'daily',
    targetCount: 1,
    schedule: [0, 1, 2, 3, 4, 5, 6],
  },
];

export type MoodValue = 'great' | 'good' | 'okay' | 'tired' | 'stressed';

export const MOOD_OPTIONS: { key: MoodValue; emoji: string; label: string; color: string }[] = [
  { key: 'great', emoji: '🤩', label: 'Great', color: '#1F6F54' },
  { key: 'good', emoji: '😊', label: 'Good', color: '#2E74B5' },
  { key: 'okay', emoji: '😌', label: 'Okay', color: '#C47A19' },
  { key: 'tired', emoji: '😴', label: 'Tired', color: '#6E5CA8' },
  { key: 'stressed', emoji: '😤', label: 'Tense', color: '#C94A4A' },
];

export interface DailyReflection {
  mood?: MoodValue;
  note?: string;
  updatedAt: string;
}

export interface FocusSession {
  id: string;
  date: string;
  minutes: number;
  habitId?: string;
  completedAt: string;
}

export interface Habit {
  id: string;
  name: string;
  icon: string;
  color: string;
  type: 'daily' | 'volume';
  targetCount: number;
  createdAt: string;
  reminderHour?: number;
  reminderMinute?: number;
}

export interface HabitLog {
  id: string;
  habitId: string;
  date: string;
  completedCount: number;
  fullyCompletedAt?: string;
}

export interface Challenge {
  id: string;
  habitIds: string[];
  durationDays: number;
  startDate: string;
  name: string;
  completedDays: string[];
  rewardClaimed: boolean;
}

export interface AIInsight {
  id: string;
  type: 'nudge' | 'weekly_summary' | 'monthly_summary';
  content: string;
  generatedAt: string;
}

export interface AppState {
  userName: string;
  onboardingComplete: boolean;
  habits: Habit[];
  logs: HabitLog[];
  challenges: Challenge[];
}
