export type HabitCategory =
  | 'wellness'
  | 'fitness'
  | 'mind'
  | 'growth'
  | 'routine'
  | 'other';

export const HABIT_CATEGORIES: { key: HabitCategory; label: string; emoji: string; color: string }[] = [
  { key: 'wellness', label: 'Wellness', emoji: '🌿', color: '#10B981' },
  { key: 'fitness', label: 'Fitness', emoji: '💪', color: '#FF6B6B' },
  { key: 'mind', label: 'Mind', emoji: '🧘', color: '#8B5CF6' },
  { key: 'growth', label: 'Growth', emoji: '📚', color: '#0EA5E9' },
  { key: 'routine', label: 'Routine', emoji: '☀️', color: '#F59E0B' },
  { key: 'other', label: 'Other', emoji: '✨', color: '#EC4899' },
];

export type MoodValue = 'great' | 'good' | 'okay' | 'tired' | 'stressed';

export const MOOD_OPTIONS: { key: MoodValue; emoji: string; label: string; color: string }[] = [
  { key: 'great', emoji: '🤩', label: 'Great', color: '#10B981' },
  { key: 'good', emoji: '😊', label: 'Good', color: '#0EA5E9' },
  { key: 'okay', emoji: '😌', label: 'Okay', color: '#F59E0B' },
  { key: 'tired', emoji: '😴', label: 'Tired', color: '#8B5CF6' },
  { key: 'stressed', emoji: '😤', label: 'Tense', color: '#EC4899' },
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
