import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Animated,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useStore } from '../../src/store';
import { Colors, Radii, Shadows, Spacing } from '../../src/theme';
import { HABIT_CATEGORIES, HabitCategory, MOOD_OPTIONS } from '../../src/types';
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

  const habits = useStore(s => s.habits);
  const logs = useStore(s => s.logs);
  const userName = useStore(s => s.userName);
  const habitCategories = useStore(s => s.habitCategories);
  const dailyReflections = useStore(s => s.dailyReflections);
  const focusSessions = useStore(s => s.focusSessions);
  const frozenDates = useStore(s => s.frozenDates);
  const logHabitForDate = useStore(s => s.logHabitForDate);
  const unlogHabitForDate = useStore(s => s.unlogHabitForDate);
  const deleteHabit = useStore(s => s.deleteHabit);
  const setDailyMood = useStore(s => s.setDailyMood);
  const setDailyNote = useStore(s => s.setDailyNote);
  const fetchAIInsight = useStore(s => s.fetchAIInsight);
  const aiInsights = useStore(s => s.aiInsights);
  const aiLoading = useStore(s => s.aiLoading);

  const todayStr = todayKey();
  const [selectedDate, setSelectedDate] = useState(todayStr);
  const [filter, setFilter] = useState<HabitFilter>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | HabitCategory>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [showNoteInput, setShowNoteInput] = useState(false);
  const [allDoneOverlay, setAllDoneOverlay] = useState(false);
  const [nudgeError, setNudgeError] = useState<string | null>(null);

  const reflection = dailyReflections[selectedDate];
  const isFrozen = frozenDates.includes(selectedDate);

  const nudge = useMemo(
    () => aiInsights.find(i => i.type === 'nudge'),
    [aiInsights],
  );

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

  const focusMinutesToday = useMemo(
    () => focusSessions.filter(s => s.date === selectedDate).reduce((sum, s) => sum + s.minutes, 0),
    [focusSessions, selectedDate],
  );

  const progress = habits.length > 0 ? completedCount / habits.length : 0;
  const barAnim = useRef(new Animated.Value(progress)).current;

  useEffect(() => {
    Animated.spring(barAnim, {
      toValue: progress,
      useNativeDriver: false,
      tension: 65,
      friction: 9,
    }).start();
  }, [progress, barAnim]);

  const filteredHabits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return habits.filter(h => {
      if (q && !h.name.toLowerCase().includes(q)) return false;
      if (categoryFilter !== 'all' && (habitCategories[h.id] ?? 'wellness') !== categoryFilter) {
        return false;
      }
      if (filter === 'all') return true;
      const log = dayLogs.get(h.id);
      const isDone = Boolean(log && log.completedCount >= h.targetCount);
      return filter === 'done' ? isDone : !isDone;
    });
  }, [habits, dayLogs, filter, categoryFilter, searchQuery, habitCategories]);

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
          }, 600);
        }
      }
      return result;
    },
    [logHabitForDate, selectedDate, todayStr],
  );

  const handleUnlog = useCallback(
    (habitId: string) => unlogHabitForDate(habitId, selectedDate),
    [unlogHabitForDate, selectedDate],
  );

  const handleEdit = useCallback(
    (habitId: string) => router.push({ pathname: '/habit-modal', params: { editId: habitId } }),
    [router],
  );

  const handleFocus = useCallback(
    (habitId: string) => router.push({ pathname: '/(tabs)/focus', params: { habitId } }),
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
        {/* Playful Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={styles.greeting}>
              {greeting()}{userName ? `, ${userName}` : ''} ☀️
            </Text>
            <Text style={styles.date}>
              {formatSelectedLabel(selectedDate, todayStr)}
              {!isViewingToday ? ' · Backfilling' : ''}
              {isFrozen ? ' · ❄️ Rest day' : ''}
            </Text>
          </View>
          {!isViewingToday ? (
            <TouchableOpacity
              style={styles.todayPill}
              onPress={() => setSelectedDate(todayStr)}
              activeOpacity={0.8}
            >
              <Text style={styles.todayPillText}>Today</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={styles.focusShortcut}
              onPress={() => router.push('/(tabs)/focus')}
              activeOpacity={0.8}
            >
              <Text style={styles.focusShortcutText}>⏱ {focusMinutesToday}m</Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Interactive 7-Day Week Strip */}
        <View style={styles.weekStrip}>
          {weekKeys.map(dateKeyStr => {
            const d = parseDateKey(dateKeyStr);
            const isSelected = dateKeyStr === selectedDate;
            const isToday = dateKeyStr === todayStr;
            const dayFrozen = frozenDates.includes(dateKeyStr);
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
                    dayFrozen && { backgroundColor: Colors.sky },
                    allDone && { backgroundColor: isSelected ? Colors.white : Colors.mint },
                    someDone && { backgroundColor: isSelected ? '#FDE68A' : Colors.amber },
                  ]}
                />
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Hero Progress Card */}
        <View style={styles.progressCard}>
          <View style={styles.progressRow}>
            <View style={{ flex: 1 }}>
              <View style={styles.labelPill}>
                <Text style={styles.progressLabel}>
                  {isViewingToday ? "TODAY'S GOAL" : 'DAY PROGRESS'}
                </Text>
              </View>
              <View style={styles.countRow}>
                <Text style={styles.countBig}>{completedCount}</Text>
                <Text style={styles.countOf}> / {habits.length} done</Text>
              </View>
            </View>
            <ProgressRing
              progress={progress}
              size={76}
              strokeWidth={8}
              color={progress === 1 && habits.length > 0 ? Colors.mint : Colors.accent}
              trackColor={Colors.white}
              label={`${Math.round(progress * 100)}%`}
              labelSize={16}
            />
          </View>

          <View style={styles.barBg}>
            <Animated.View
              style={[
                styles.barFill,
                {
                  backgroundColor: progress === 1 && habits.length > 0 ? Colors.mint : Colors.accent,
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
            <View style={[styles.metricPill, { backgroundColor: Colors.white }]}>
              <Text style={styles.metricValue}>🔥 {topStreak}d</Text>
              <Text style={styles.metricLabel}>Top streak</Text>
            </View>
            <View style={[styles.metricPill, { backgroundColor: Colors.white }]}>
              <Text style={styles.metricValue}>📈 {weekRate}%</Text>
              <Text style={styles.metricLabel}>7-day rate</Text>
            </View>
            <View style={[styles.metricPill, { backgroundColor: Colors.white }]}>
              <Text style={styles.metricValue}>⏱ {focusMinutesToday}m</Text>
              <Text style={styles.metricLabel}>Focused</Text>
            </View>
          </View>

          {completedCount === habits.length && habits.length > 0 && (
            <Text style={styles.allDone}>
              {isViewingToday ? 'Woohoo! Perfect day! 🎉' : 'Every habit crushed on this day! ✨'}
            </Text>
          )}
        </View>

        {/* Daily Mood Check-in & Quick Note */}
        <View style={styles.moodCard}>
          <View style={styles.moodHeader}>
            <Text style={styles.moodTitle}>How are you feeling?</Text>
            <TouchableOpacity onPress={() => setShowNoteInput(v => !v)}>
              <Text style={styles.noteToggle}>
                {reflection?.note ? '📝 Edit note' : showNoteInput ? 'Hide note' : '+ Add note'}
              </Text>
            </TouchableOpacity>
          </View>
          <View style={styles.moodRow}>
            {MOOD_OPTIONS.map(m => {
              const selected = reflection?.mood === m.key;
              return (
                <TouchableOpacity
                  key={m.key}
                  style={[
                    styles.moodChip,
                    selected && { backgroundColor: m.color + '22', borderColor: m.color },
                  ]}
                  onPress={() => {
                    setDailyMood(selectedDate, m.key);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  }}
                >
                  <Text style={styles.moodEmoji}>{m.emoji}</Text>
                  <Text style={[styles.moodLabel, selected && { color: m.color }]}>{m.label}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {(showNoteInput || Boolean(reflection?.note)) && (
            <TextInput
              style={styles.noteInput}
              placeholder="Write a quick reflection or win for today..."
              placeholderTextColor={Colors.textSubtle}
              value={reflection?.note ?? ''}
              onChangeText={txt => setDailyNote(selectedDate, txt)}
              multiline
            />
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
                  <ActivityIndicator size="small" color={Colors.purple} />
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
                Tap "Get tip" for a cheerful nudge based on your streaks.
              </Text>
            )}
          </View>
        )}

        {/* Habits Header */}
        <View style={styles.sectionRow}>
          <Text style={styles.sectionTitle}>Your Habits</Text>
          <View style={styles.countBadge}>
            <Text style={styles.habitCount}>{habits.length}/5</Text>
          </View>
        </View>

        {/* Search & Filters */}
        {habits.length > 0 && (
          <>
            <TextInput
              style={styles.searchInput}
              placeholder="🔍 Search habits..."
              placeholderTextColor={Colors.textSubtle}
              value={searchQuery}
              onChangeText={setSearchQuery}
            />

            <View style={styles.filterRow}>
              {(['all', 'remaining', 'done'] as HabitFilter[]).map(tab => {
                const active = filter === tab;
                const label =
                  tab === 'all'
                    ? `All (${habits.length})`
                    : tab === 'remaining'
                      ? `Left (${habits.length - completedCount})`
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

            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.catScroll}>
              <TouchableOpacity
                style={[styles.catChip, categoryFilter === 'all' && styles.catChipActive]}
                onPress={() => setCategoryFilter('all')}
              >
                <Text style={[styles.catChipText, categoryFilter === 'all' && styles.catChipTextActive]}>
                  🌈 All
                </Text>
              </TouchableOpacity>
              {HABIT_CATEGORIES.map(c => {
                const active = categoryFilter === c.key;
                return (
                  <TouchableOpacity
                    key={c.key}
                    style={[
                      styles.catChip,
                      active && { backgroundColor: c.color, borderColor: c.color },
                    ]}
                    onPress={() => setCategoryFilter(c.key)}
                  >
                    <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                      {c.emoji} {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </>
        )}

        {habits.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>🌱</Text>
            <Text style={styles.emptyTitle}>Fresh start!</Text>
            <Text style={styles.emptyText}>Tap the coral + button to plant your first habit.</Text>
          </View>
        )}

        {habits.length > 0 && filteredHabits.length === 0 && (
          <View style={styles.emptyState}>
            <Text style={styles.emptyEmoji}>{filter === 'remaining' ? '🎉' : '🔎'}</Text>
            <Text style={styles.emptyText}>
              {filter === 'remaining'
                ? 'Everything is checked off!'
                : 'No habits match your current filter.'}
            </Text>
          </View>
        )}

        {filteredHabits.map(habit => (
          <HabitCard
            key={habit.id}
            habit={habit}
            log={dayLogs.get(habit.id)}
            streak={streaks.get(habit.id) ?? 0}
            category={habitCategories[habit.id]}
            onLog={() => handleLog(habit.id)}
            onUnlog={() => handleUnlog(habit.id)}
            onFocus={() => handleFocus(habit.id)}
            onEdit={() => handleEdit(habit.id)}
            onLongPress={() => handleEdit(habit.id)}
            onDelete={() => handleDelete(habit.id, habit.name)}
          />
        ))}

        <View style={{ height: 100 }} />
      </ScrollView>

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
        title="All done today! 🎉"
        subtitle="Every single habit checked off. You're glowing — keep that momentum rolling!"
        buttonLabel="Woohoo!"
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
    fontWeight: '900',
    color: Colors.textPrimary,
    letterSpacing: -0.6,
  },
  date: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
    fontWeight: '600',
  },
  todayPill: {
    backgroundColor: Colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  todayPillText: {
    color: Colors.white,
    fontSize: 12,
    fontWeight: '800',
  },
  focusShortcut: {
    backgroundColor: Colors.lavenderSoft,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  focusShortcutText: {
    color: Colors.purple,
    fontSize: 12,
    fontWeight: '800',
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
    borderWidth: 1.5,
    borderColor: Colors.border,
    gap: 4,
  },
  dayCellSelected: {
    backgroundColor: Colors.textPrimary,
    borderColor: Colors.textPrimary,
  },
  dayLabel: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSubtle,
  },
  dayLabelSelected: {
    color: '#FDE68A',
  },
  dayNumber: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  dayNumberToday: {
    color: Colors.accentBright,
  },
  dayNumberSelected: {
    color: Colors.white,
  },
  dayDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: Colors.surfaceMuted,
  },
  progressCard: {
    backgroundColor: Colors.peachSoft,
    borderRadius: Radii.xl,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  labelPill: {
    alignSelf: 'flex-start',
    backgroundColor: Colors.white,
    paddingHorizontal: 9,
    paddingVertical: 3,
    borderRadius: Radii.pill,
    marginBottom: 6,
  },
  progressLabel: {
    fontSize: 10,
    fontWeight: '900',
    color: Colors.accentBright,
    letterSpacing: 0.8,
  },
  countRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  countBig: {
    fontSize: 38,
    fontWeight: '900',
    color: Colors.textPrimary,
    letterSpacing: -1.2,
  },
  countOf: {
    fontSize: 16,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  barBg: {
    height: 10,
    backgroundColor: Colors.white,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    marginTop: Spacing.md,
  },
  barFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  metricsRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: Spacing.md,
  },
  metricPill: {
    flex: 1,
    borderRadius: Radii.md,
    paddingVertical: 9,
    paddingHorizontal: 6,
    alignItems: 'center',
  },
  metricValue: {
    fontSize: 13,
    fontWeight: '900',
    color: Colors.textPrimary,
  },
  metricLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    marginTop: 2,
  },
  allDone: {
    marginTop: Spacing.sm + 4,
    textAlign: 'center',
    fontSize: 13,
    fontWeight: '800',
    color: Colors.mint,
  },
  moodCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  moodHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 10,
  },
  moodTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  noteToggle: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.purple,
  },
  moodRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  moodChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: Radii.md,
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1.5,
    borderColor: 'transparent',
  },
  moodEmoji: {
    fontSize: 20,
  },
  moodLabel: {
    fontSize: 10,
    fontWeight: '700',
    color: Colors.textMuted,
    marginTop: 2,
  },
  noteInput: {
    backgroundColor: Colors.bg,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 13,
    color: Colors.textPrimary,
    marginTop: 10,
    minHeight: 46,
  },
  nudgeCard: {
    backgroundColor: Colors.lavenderSoft,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    marginBottom: Spacing.lg,
  },
  nudgeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  nudgeTitle: {
    fontSize: 13,
    fontWeight: '900',
    color: Colors.purple,
    letterSpacing: 0.3,
  },
  nudgeRefreshBtn: {
    backgroundColor: Colors.white,
    paddingHorizontal: 12,
    paddingVertical: 5,
    borderRadius: Radii.pill,
    minWidth: 68,
    alignItems: 'center',
  },
  nudgeRefreshText: {
    color: Colors.purple,
    fontSize: 12,
    fontWeight: '800',
  },
  nudgeContent: {
    fontSize: 14,
    color: Colors.textPrimary,
    lineHeight: 20,
    fontWeight: '500',
  },
  nudgePlaceholder: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  nudgeError: {
    fontSize: 13,
    color: Colors.rose,
    fontWeight: '600',
  },
  sectionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: '900',
    color: Colors.textPrimary,
    letterSpacing: -0.4,
  },
  countBadge: {
    backgroundColor: Colors.butterSoft,
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  habitCount: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.amber,
  },
  searchInput: {
    backgroundColor: Colors.card,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 14,
    color: Colors.textPrimary,
    marginBottom: 10,
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  filterChip: {
    paddingHorizontal: 13,
    paddingVertical: 7,
    borderRadius: Radii.pill,
    backgroundColor: Colors.card,
    borderWidth: 1.5,
    borderColor: Colors.border,
  },
  filterChipActive: {
    backgroundColor: Colors.textPrimary,
    borderColor: Colors.textPrimary,
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  filterChipTextActive: {
    color: Colors.white,
  },
  catScroll: {
    marginBottom: Spacing.md,
  },
  catChip: {
    backgroundColor: Colors.card,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginRight: 8,
  },
  catChipActive: {
    backgroundColor: Colors.accent,
    borderColor: Colors.accent,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  catChipTextActive: {
    color: Colors.white,
  },
  emptyState: {
    backgroundColor: Colors.card,
    borderRadius: Radii.xl,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.xl,
    alignItems: 'center',
    marginVertical: Spacing.sm,
  },
  emptyEmoji: {
    fontSize: 42,
    marginBottom: Spacing.sm,
  },
  emptyTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  emptyText: {
    fontSize: 14,
    color: Colors.textMuted,
    textAlign: 'center',
  },
  fab: {
    position: 'absolute',
    right: 20,
    bottom: 18,
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.soft,
  },
  fabText: {
    color: Colors.white,
    fontSize: 32,
    fontWeight: '600',
    lineHeight: 34,
  },
});
