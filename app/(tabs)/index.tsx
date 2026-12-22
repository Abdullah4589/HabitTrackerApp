import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useStore } from '../../src/store';
import { Colors, Radii, Spacing } from '../../src/theme';
import HabitCard from '../../src/components/HabitCard';
import ProgressRing from '../../src/components/ProgressRing';
import CelebrationOverlay from '../../src/components/CelebrationOverlay';
import { playAllDoneSound } from '../../src/sound';
import { parseDateKey, todayKey } from '../../src/date';
import {
  buildLogIndex,
  computeAverageCompletion,
  computeStreakFromSet,
  logCompositeKey,
  recentDateKeys,
} from '../../src/stats';

type HabitFilter = 'all' | 'remaining' | 'done';

const WEEKDAY_SHORT = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

function greeting() {
  const h = new Date().getHours();
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

function formatSelectedLabel(dateStr: string, todayStr: string): string {
  if (dateStr === todayStr) {
    return parseDateKey(dateStr).toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
    });
  }
  return parseDateKey(dateStr).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

export default function HomeScreen() {
  const router = useRouter();

  // Granular Zustand selectors so unrelated store updates never trigger re-renders
  const habits = useStore(s => s.habits);
  const logs = useStore(s => s.logs);
  const userName = useStore(s => s.userName);
  const logHabitForDate = useStore(s => s.logHabitForDate);
  const unlogHabitForDate = useStore(s => s.unlogHabitForDate);
  const deleteHabit = useStore(s => s.deleteHabit);
  const fetchAIInsight = useStore(s => s.fetchAIInsight);
  const aiInsights = useStore(s => s.aiInsights);
  const aiLoading = useStore(s => s.aiLoading);

  const todayStr = todayKey();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [filter, setFilter] = useState<HabitFilter>('all');
  const [allDoneOverlay, setAllDoneOverlay] = useState(false);
  const [nudgeError, setNudgeError] = useState<string | null>(null);

  const nudge = useMemo(
    () => aiInsights.find(i => i.type === 'nudge'),
    [aiInsights],
  );

  // Single O(L) pass over logs; all per-habit / per-day lookups below are O(1)
  const logIndex = useMemo(() => buildLogIndex(logs), [logs]);
  const weekKeys = useMemo(() => recentDateKeys(7, todayStr), [todayStr]);

  const { completedCount, topStreak, weekRate, dayLogs, streaks } = useMemo(() => {
    const nextDayLogs = new Map<string, ReturnType<typeof logIndex.byHabitAndDate.get>>();
    const nextStreaks = new Map<string, number>();
    let done = 0;
    let best = 0;

    for (let i = 0; i < habits.length; i++) {
      const h = habits[i];
      const log = logIndex.byHabitAndDate.get(logCompositeKey(h.id, selectedDate));
      nextDayLogs.set(h.id, log);
      if (log && log.completedCount >= h.targetCount) done++;

      const streak = computeStreakFromSet(logIndex.completedByHabit.get(h.id), todayStr);
      nextStreaks.set(h.id, streak);
      if (streak > best) best = streak;
    }

    return {
      completedCount: done,
      topStreak: best,
      weekRate: computeAverageCompletion(habits, logIndex, 7, todayStr),
      dayLogs: nextDayLogs,
      streaks: nextStreaks,
    };
  }, [habits, logIndex, selectedDate, todayStr]);

  const progress = habits.length > 0 ? completedCount / habits.length : 0;
  const barAnim = useRef(new Animated.Value(progress)).current;

  // Keep the progress bar in sync on every change (log, unlog, delete, add, hydrate, date switch)
  useEffect(() => {
    Animated.spring(barAnim, {
      toValue: progress,
      useNativeDriver: false,
      tension: 65,
      friction: 9,
    }).start();
  }, [progress, barAnim]);

  const filteredHabits = useMemo(() => {
    if (filter === 'all') return habits;
    return habits.filter(h => {
      const log = dayLogs.get(h.id);
      const isDone = Boolean(log && log.completedCount >= h.targetCount);
      return filter === 'done' ? isDone : !isDone;
    });
  }, [habits, dayLogs, filter]);

  const handleGetNudge = useCallback(async () => {
    setNudgeError(null);
    try {
      await fetchAIInsight('nudge');
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : '';
      setNudgeError(msg || 'Could not reach AI service. Try again later.');
    }
  }, [fetchAIInsight]);

  const handleLog = useCallback(
    (habitId: string) => {
      const result = logHabitForDate(habitId, selectedDate);

      if (result === 'completed' && selectedDate === todayStr) {
        const { logs: updatedLogs, habits: currentHabits } = useStore.getState();
        const nextIndex = buildLogIndex(updatedLogs);
        let newCompleted = 0;
        for (let i = 0; i < currentHabits.length; i++) {
          const h = currentHabits[i];
          const log = nextIndex.byHabitAndDate.get(logCompositeKey(h.id, todayStr));
          if (log && log.completedCount >= h.targetCount) newCompleted++;
        }
        if (currentHabits.length > 0 && newCompleted === currentHabits.length) {
          setTimeout(() => {
            setAllDoneOverlay(true);
            playAllDoneSound();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
            setTimeout(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), 300);
          }, 650);
        }
      }

      return result;
    },
    [logHabitForDate, selectedDate, todayStr],
  );

  const handleUnlog = useCallback(
    (habitId: string) => {
      unlogHabitForDate(habitId, selectedDate);
    },
    [unlogHabitForDate, selectedDate],
  );

  const handleEdit = useCallback(
    (habitId: string) => {
      router.push({ pathname: '/habit-modal', params: { editId: habitId } });
    },
    [router],
  );

  const handleDelete = useCallback(
    (habitId: string, habitName: string) => {
      if (Platform.OS === 'web') {
        if (window.confirm(`Delete "${habitName}" and all of its history?`)) {
          deleteHabit(habitId);
        }
      } else {
        Alert.alert(
          'Delete Habit',
          `Delete "${habitName}" and all of its history? This cannot be undone.`,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Delete', style: 'destructive', onPress: () => deleteHabit(habitId) },
          ],
        );
      }
    },
    [deleteHabit],
  );

  const isViewingToday = selectedDate === todayStr;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>
              {greeting()}{userName ? `, ${userName}` : ''}
            </Text>
            <Text style={styles.date}>
              {formatSelectedLabel(selectedDate, todayStr)}
              {!isViewingToday ? ' · Backfilling' : ''}
            </Text>
          </View>
          {!isViewingToday && (
            <TouchableOpacity
              style={styles.todayPill}
              onPress={() => setSelectedDate(todayStr)}
              activeOpacity={0.8}
            >
              <Text style={styles.todayPillText}>Today</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Interactive 7-Day Week Strip */}
        <View style={styles.weekStrip}>
          {weekKeys.map(dateKeyStr => {
            const d = parseDateKey(dateKeyStr);
            const isSelected = dateKeyStr === selectedDate;
            const isToday = dateKeyStr === todayStr;
            let dayDone = 0;
            for (let i = 0; i < habits.length; i++) {
              const log = logIndex.byHabitAndDate.get(logCompositeKey(habits[i].id, dateKeyStr));
              if (log && log.completedCount >= habits[i].targetCount) dayDone++;
            }
            const allDone = habits.length > 0 && dayDone === habits.length;
            const someDone = dayDone > 0 && !allDone;

            return (
              <TouchableOpacity
                key={dateKeyStr}
                style={[styles.dayCell, isSelected && styles.dayCellSelected]}
                onPress={() => setSelectedDate(dateKeyStr)}
                activeOpacity={0.75}
              >
                <Text style={[styles.dayLabel, isSelected && styles.dayLabelSelected]}>
                  {WEEKDAY_SHORT[d.getDay()]}
                </Text>
                <Text
                  style={[
                    styles.dayNumber,
                    isToday && !isSelected && styles.dayNumberToday,
                    isSelected && styles.dayNumberSelected,
                  ]}
                >
                  {d.getDate()}
                </Text>
                <View
                  style={[
                    styles.dayDot,
                    allDone && styles.dayDotComplete,
                    someDone && styles.dayDotPartial,
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Progress Card */}
        <View style={styles.progressCard}>
          <View style={styles.progressRow}>
            <View style={{ flex: 1 }}>
              <Text style={styles.progressLabel}>
                {isViewingToday ? "TODAY'S PROGRESS" : 'DAY PROGRESS'}
              </Text>
              <View style={styles.countRow}>
                <Text style={styles.countBig}>{completedCount}</Text>
                <Text style={styles.countOf}> / {habits.length} habits</Text>
              </View>
            </View>
            <ProgressRing
              progress={progress}
              size={68}
              strokeWidth={5}
              color={progress === 1 && habits.length > 0 ? Colors.accentBright : Colors.accent}
              label={`${Math.round(progress * 100)}%`}
            />
          </View>

          <View style={styles.barBg}>
            <Animated.View
              style={[
                styles.barFill,
                {
                  width: barAnim.interpolate({
                    inputRange: [0, 1],
                    outputRange: ['0%', '100%'],
                    extrapolate: 'clamp',
                  }),
                },
              ]}
            />
          </View>

          <View style={styles.metricsRow}>
            <View style={styles.metricPill}>
              <Text style={styles.metricValue}>🔥 {topStreak}d</Text>
              <Text style={styles.metricLabel}>Top streak</Text>
            </View>
            <View style={styles.metricPill}>
              <Text style={styles.metricValue}>📈 {weekRate}%</Text>
              <Text style={styles.metricLabel}>7-day rate</Text>
            </View>
            <View style={styles.metricPill}>
              <Text style={styles.metricValue}>✅ {completedCount}/{habits.length}</Text>
              <Text style={styles.metricLabel}>Completed</Text>
            </View>
          </View>

          {completedCount === habits.length && habits.length > 0 && (
            <Text style={styles.allDone}>
              {isViewingToday ? 'Perfect day! Keep the streak alive 🔥' : 'All habits completed on this day ✨'}
            </Text>
          )}
        </View>

        {/* AI Coaching Nudge */}
        {habits.length > 0 && (
          <View style={styles.nudgeCard}>
            <View style={styles.nudgeHeader}>
              <Text style={styles.nudgeTitle}>✨ AI Coach</Text>
              <TouchableOpacity
                onPress={handleGetNudge}
                disabled={aiLoading}
                style={styles.nudgeRefreshBtn}
                activeOpacity={0.8}
              >
                {aiLoading ? (
                  <ActivityIndicator size="small" color={Colors.accentBright} />
                ) : (
                  <Text style={styles.nudgeRefreshText}>{nudge ? 'Refresh ↻' : 'Get tip'}</Text>
                )}
              </TouchableOpacity>
            </View>
            {nudgeError ? (
              <Text style={styles.nudgeError}>{nudgeError}</Text>
            ) : nudge ? (
              <Text style={styles.nudgeContent}>{nudge.content}</Text>
            ) : (
              <Text style={styles.nudgePlaceholder}>
                Tap "Get tip" for a personalized coaching message based on your streaks.
              </Text>
            )}
          </View>
        )}

        {/* Habits header + filters */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Habits</Text>
          <Text style={styles.habitCount}>{habits.length}/5</Text>
        </View>

        {habits.length > 0 && (
          <View style={styles.filterRow}>
            {(['all', 'remaining', 'done'] as HabitFilter[]).map(tab => {
              const active = filter === tab;
              const label =
                tab === 'all'
                  ? `All (${habits.length})`
                  : tab === 'remaining'
                    ? `Remaining (${habits.length - completedCount})`
                    : `Done (${completedCount})`;
              return (
                <TouchableOpacity
                  key={tab}
                  style={[styles.filterChip, active && styles.filterChipActive]}
                  onPress={() => setFilter(tab)}
                  activeOpacity={0.75}
                >
                  <Text style={[styles.filterChipText, active && styles.filterChipTextActive]}>
                    {label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        )}

        {habits.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>🌱</Text>
            <Text style={styles.emptyText}>No habits yet. Tap + to create one.</Text>
          </View>
        )}

        {habits.length > 0 && filteredHabits.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>{filter === 'remaining' ? '🎉' : '⏳'}</Text>
            <Text style={styles.emptyText}>
              {filter === 'remaining'
                ? 'Everything is checked off!'
                : 'No completed habits yet for this day.'}
            </Text>
          </View>
        )}

        {habits.length > 0 && habits.length < 3 && (
          <Text style={styles.hintText}>
            Add at least {3 - habits.length} more habit{3 - habits.length > 1 ? 's' : ''} to build a strong routine.
          </Text>
        )}

        {habits.length >= 5 && (
          <Text style={styles.hintText}>
            Maximum 5 habits reached. Remove one to add another.
          </Text>
        )}

        {filteredHabits.map(habit => (
          <HabitCard
            key={habit.id}
            habit={habit}
            log={dayLogs.get(habit.id)}
            streak={streaks.get(habit.id) ?? 0}
            onLog={() => handleLog(habit.id)}
            onUnlog={() => handleUnlog(habit.id)}
            onEdit={() => handleEdit(habit.id)}
            onLongPress={() => handleEdit(habit.id)}
            onDelete={() => handleDelete(habit.id, habit.name)}
          />
        ))}

        <View style={{ height: 100 }} />
      </ScrollView>

      {/* FAB — hidden at max capacity */}
      {habits.length < 5 && (
        <TouchableOpacity
          style={styles.fab}
          onPress={() => router.push('/habit-modal')}
          activeOpacity={0.85}
          accessibilityLabel="Add new habit"
        >
          <Text style={styles.fabText}>+</Text>
        </TouchableOpacity>
      )}

      <CelebrationOverlay
        visible={allDoneOverlay}
        title="All done today!"
        subtitle="You completed every habit today. You're on a roll — keep going tomorrow!"
        buttonLabel="Amazing!"
        onDismiss={() => setAllDoneOverlay(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  container: {
    paddingHorizontal: Spacing.md,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  greeting: {
    fontSize: 25,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  date: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
    fontWeight: '500',
  },
  todayPill: {
    backgroundColor: Colors.accentSoft,
    borderWidth: 1,
    borderColor: Colors.accent,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
  },
  todayPillText: {
    color: Colors.accentBright,
    fontSize: 12,
    fontWeight: '700',
  },
  weekStrip: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: Spacing.md,
  },
  dayCell: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 10,
    borderRadius: Radii.md,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
    gap: 4,
  },
  dayCellSelected: {
    backgroundColor: Colors.cardElevated,
    borderColor: Colors.accent,
  },
  dayLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textSubtle,
  },
  dayLabelSelected: {
    color: Colors.accentBright,
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  dayNumberToday: {
    color: Colors.accentBright,
  },
  dayNumberSelected: {
    color: Colors.textPrimary,
  },
  dayDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: Colors.border,
  },
  dayDotPartial: {
    backgroundColor: Colors.amber,
  },
  dayDotComplete: {
    backgroundColor: Colors.accentBright,
  },
  progressCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.border,
    marginBottom: Spacing.md,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  progressLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSubtle,
    letterSpacing: 0.9,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    marginTop: 4,
  },
  countBig: {
    fontSize: 34,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -1,
  },
  countOf: {
    fontSize: 15,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  barBg: {
    height: 8,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    marginTop: Spacing.md,
  },
  barFill: {
    height: '100%',
    backgroundColor: Colors.accent,
    borderRadius: Radii.pill,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.md,
  },
  metricPill: {
    flex: 1,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.sm,
    paddingVertical: 8,
    paddingHorizontal: 8,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: Colors.border,
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '600',
    color: Colors.textSubtle,
    marginTop: 2,
  },
  allDone: {
    marginTop: Spacing.md,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '700',
    color: Colors.accentBright,
  },
  nudgeCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    marginBottom: Spacing.lg,
  },
  nudgeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  nudgeTitle: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.purple,
    letterSpacing: 0.4,
  },
  nudgeRefreshBtn: {
    backgroundColor: Colors.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    minWidth: 64,
    alignItems: 'center',
  },
  nudgeRefreshText: {
    color: Colors.accentBright,
    fontSize: 12,
    fontWeight: '700',
  },
  nudgeContent: {
    fontSize: 14,
    color: Colors.textSecondary,
    lineHeight: 20,
  },
  nudgePlaceholder: {
    fontSize: 13,
    color: Colors.textMuted,
    lineHeight: 19,
  },
  nudgeError: {
    fontSize: 13,
    color: Colors.rose,
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.3,
  },
  habitCount: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSubtle,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.md,
  },
  filterChip: {
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: Radii.pill,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.accentSoft,
    borderColor: Colors.accent,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  filterChipTextActive: {
    color: Colors.accentBright,
  },
  hintText: {
    fontSize: 12,
    color: Colors.textSubtle,
    marginBottom: Spacing.sm,
  },
  emptyState: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xl,
    alignItems: 'center',
    marginVertical: Spacing.sm,
  },
  emptyEmoji: {
    fontSize: 36,
    marginBottom: Spacing.sm,
  },
  emptyText: {
    fontSize: 14,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 20,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: Colors.accent,
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 8,
  },
  fabText: {
    color: Colors.white,
    fontSize: 28,
    fontWeight: '600',
    lineHeight: 30,
  },
});
