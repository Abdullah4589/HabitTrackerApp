import { supabase } from './supabase';
import { Habit, HabitLog, AIInsight } from './types';
import {
  buildLogIndex,
  computeBestStreakFromSet,
  computeStreakFromSet,
  countCompletedDaysInWindow,
} from './stats';

export interface HabitStat {
  name: string;
  icon: string;
  currentStreak: number;
  bestStreak: number;
  last7Days: number;
  completedLast7: number;
  last30Days: number;
  completedLast30: number;
}

export function buildHabitStats(habits: Habit[], logs: HabitLog[]): {
  stats: HabitStat[];
  overallAvg7: number;
  overallAvg30: number;
} {
  const index = buildLogIndex(logs);

  const stats: HabitStat[] = habits.map(h => {
    const completedDates = index.completedByHabit.get(h.id);
    const completedLast7 = countCompletedDaysInWindow(completedDates, 7);
    const completedLast30 = countCompletedDaysInWindow(completedDates, 30);
    return {
      name: h.name,
      icon: h.icon,
      currentStreak: computeStreakFromSet(completedDates),
      bestStreak: computeBestStreakFromSet(completedDates),
      last7Days: Math.round((completedLast7 / 7) * 100),
      completedLast7,
      last30Days: Math.round((completedLast30 / 30) * 100),
      completedLast30,
    };
  });

  const overallAvg7 =
    stats.length > 0
      ? Math.round(stats.reduce((s, h) => s + h.last7Days, 0) / stats.length)
      : 0;
  const overallAvg30 =
    stats.length > 0
      ? Math.round(stats.reduce((s, h) => s + h.last30Days, 0) / stats.length)
      : 0;

  return { stats, overallAvg7, overallAvg30 };
}

export async function fetchInsight(
  type: AIInsight['type'],
  habits: Habit[],
  logs: HabitLog[],
  userName: string,
): Promise<AIInsight> {
  const { data: sessionData } = await supabase.auth.getSession();
  const token = sessionData.session?.access_token;
  if (!token) throw new Error('Not authenticated');

  const { stats, overallAvg7, overallAvg30 } = buildHabitStats(habits, logs);

  const { data, error } = await supabase.functions.invoke('ai-insights', {
    body: { type, habitStats: stats, userName, overallAvg7, overallAvg30 },
  });

  if (error) {
    // Extract the actual error body from the edge function response
    let msg = error.message ?? 'Edge function error';
    try {
      const context = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
      const body = await context?.json?.();
      if (body?.error) msg = body.error;
      console.error('[ai] Edge function response body:', body);
    } catch {}
    throw new Error(msg);
  }
  if (data?.error) throw new Error(data.error);

  return {
    id: data.id,
    type: data.type,
    content: data.content,
    generatedAt: data.generatedAt,
  };
}
