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
import { concentricRadius, Radii, Shadows, Spacing, Typography } from '../../src/theme';
import { useTheme } from '../../src/useTheme';
import { springTo, useReducedMotion } from '../../src/motion';
import SpringPressable from '../../src/components/motion/SpringPressable';
import OdometerText from '../../src/components/motion/OdometerText';
import {
  MAX_HABITS,
  MOOD_OPTIONS,
  TIME_OF_DAY_OPTIONS,
  TimeOfDay,
} from '../../src/types';
import { isHabitScheduledOnDate } from '../../src/schedules';
import HabitCard from '../../src/components/HabitCard';
import ProgressRing from '../../src/components/ProgressRing';
import CelebrationOverlay from '../../src/components/CelebrationOverlay';
import {
  ChevronDownIcon,
  ChevronRightIcon,
  FlameIcon,
  FocusIcon,
  PlusIcon,
  SearchIcon,
  SnowflakeIcon,
  SparklesIcon,
  SunIcon,
  SunriseIcon,
  SunsetIcon,
} from '../../src/components/Icons';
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
      month: 'short',
      day: 'numeric',
    });
  }
  return parseDateKey(dateStr).toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function RoutineIcon({ routine, color }: { routine: TimeOfDay; color: string }) {
  if (routine === 'morning') return <SunriseIcon size={15} color={color} />;
  if (routine === 'afternoon') return <SunIcon size={15} color={color} />;
  if (routine === 'evening') return <SunsetIcon size={15} color={color} />;
  return <SparklesIcon size={15} color={color} />;
}

export default function HomeScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();

  const habits = useStore(s => s.habits);
  const logs = useStore(s => s.logs);
  const userName = useStore(s => s.userName);
  const habitCategories = useStore(s => s.habitCategories);
  const habitRoutines = useStore(s => s.habitRoutines);
  const habitSchedules = useStore(s => s.habitSchedules);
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
  const [showAllDays, setShowAllDays] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [showMoodPanel, setShowMoodPanel] = useState(false);
  const [collapsedRoutines, setCollapsedRoutines] = useState<Record<string, boolean>>({});
  const [allDoneOverlay, setAllDoneOverlay] = useState(false);
  const [nudgeError, setNudgeError] = useState<string | null>(null);

  const reflection = dailyReflections[selectedDate];
  const isFrozen = frozenDates.includes(selectedDate);
  const currentMoodMeta = MOOD_OPTIONS.find(m => m.key === reflection?.mood);

  const nudge = useMemo(
    () => aiInsights.find(i => i.type === 'nudge'),
    [aiInsights],
  );

  const logIndex = useMemo(() => buildLogIndex(logs), [logs]);
  const weekKeys = useMemo(() => recentDateKeys(7, todayStr), [todayStr]);

  const {
    scheduledHabits,
    completedCount,
    topStreak,
    weekRate,
    dayLogs,
    streaks,
  } = useMemo(() => {
    const nextDayLogs = new Map<string, ReturnType<typeof logIndex.byHabitAndDate.get>>();
    const nextStreaks = new Map<string, number>();
    const scheduled: typeof habits = [];
    let done = 0;
    let best = 0;

    for (let i = 0; i < habits.length; i++) {
      const h = habits[i];
      const log = logIndex.byHabitAndDate.get(logCompositeKey(h.id, selectedDate));
      nextDayLogs.set(h.id, log);

      const isSched = isHabitScheduledOnDate(habitSchedules[h.id], selectedDate);
      if (isSched) {
        scheduled.push(h);
        if (log && log.completedCount >= h.targetCount) done++;
      }

      const streak = computeStreakFromSet(logIndex.completedByHabit.get(h.id), todayStr);
      nextStreaks.set(h.id, streak);
      if (streak > best) best = streak;
    }

    return {
      scheduledHabits: scheduled,
      completedCount: done,
      topStreak: best,
      weekRate: computeAverageCompletion(habits, logIndex, 7, todayStr),
      dayLogs: nextDayLogs,
      streaks: nextStreaks,
    };
  }, [habits, habitSchedules, logIndex, selectedDate, todayStr]);

  const focusMinutesToday = useMemo(
    () => focusSessions.filter(s => s.date === selectedDate).reduce((sum, s) => sum + s.minutes, 0),
    [focusSessions, selectedDate],
  );

  const totalScheduled = scheduledHabits.length;
  const progress = totalScheduled > 0 ? completedCount / totalScheduled : 0;
  const barAnim = useRef(new Animated.Value(progress)).current;

  useEffect(() => {
    springTo(barAnim, progress, 'soft', {
      useNativeDriver: false,
      reducedMotion,
    }).start();
  }, [progress, barAnim, reducedMotion]);

  const visibleHabits = useMemo(() => {
    const base = showAllDays ? habits : scheduledHabits;
    const q = searchQuery.trim().toLowerCase();
    return base.filter(h => {
      if (q && !h.name.toLowerCase().includes(q)) return false;
      if (filter === 'all') return true;
      const log = dayLogs.get(h.id);
      const isDone = Boolean(log && log.completedCount >= h.targetCount);
      return filter === 'done' ? isDone : !isDone;
    });
  }, [habits, scheduledHabits, showAllDays, searchQuery, filter, dayLogs]);

  const routineGroups = useMemo(() => {
    return TIME_OF_DAY_OPTIONS.map(opt => {
      const items = visibleHabits.filter(h => (habitRoutines[h.id] ?? 'anytime') === opt.key);
      let done = 0;
      for (const h of items) {
        const log = dayLogs.get(h.id);
        if (log && log.completedCount >= h.targetCount) done++;
      }
      return { ...opt, items, done };
    }).filter(g => g.items.length > 0);
  }, [visibleHabits, habitRoutines, dayLogs]);

  const toggleRoutineSection = useCallback((key: TimeOfDay) => {
    setCollapsedRoutines(prev => ({ ...prev, [key]: !prev[key] }));
  }, []);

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
        const { logs: updatedLogs, habits: currentHabits, habitSchedules: curSchedules } = useStore.getState();
        const nextIndex = buildLogIndex(updatedLogs);
        let schedTotal = 0;
        let newCompleted = 0;
        for (let i = 0; i < currentHabits.length; i++) {
          const h = currentHabits[i];
          if (!isHabitScheduledOnDate(curSchedules[h.id], todayStr)) continue;
          schedTotal++;
          const log = nextIndex.byHabitAndDate.get(logCompositeKey(h.id, todayStr));
          if (log && log.completedCount >= h.targetCount) newCompleted++;
        }
        if (schedTotal > 0 && newCompleted === schedTotal) {
          setTimeout(() => {
            setAllDoneOverlay(true);
            playAllDoneSound();
            Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          }, 500);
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
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
      >
        {/* Editorial Header */}
        <View style={styles.header}>
          <View style={{ flex: 1 }}>
            <Text style={[styles.dateKicker, { color: colors.textMuted }]}>
              {formatSelectedLabel(selectedDate, todayStr).toUpperCase()}
              {!isViewingToday ? ' · BACKFILL' : ''}
            </Text>
            <Text style={[styles.greeting, { color: colors.textPrimary }]} numberOfLines={1}>
              {greeting()}{userName ? `, ${userName}` : ''}
            </Text>
          </View>

          <View style={styles.headerActions}>
            {!isViewingToday && (
              <SpringPressable
                onPress={() => setSelectedDate(todayStr)}
                haptic
                contentStyle={[styles.todayPill, { backgroundColor: colors.surfaceMuted, borderColor: colors.borderStrong }]}
              >
                <Text style={[styles.todayPillText, { color: colors.textPrimary }]}>Today</Text>
              </SpringPressable>
            )}
            {habits.length < MAX_HABITS && (
              <SpringPressable
                onPress={() => router.push('/habit-modal')}
                haptic
                accessibilityLabel="Add new habit"
                contentStyle={[styles.addBtn, { backgroundColor: colors.accent }]}
              >
                <PlusIcon size={18} color={colors.textOnAccent} />
              </SpringPressable>
            )}
          </View>
        </View>

        {isFrozen && (
          <View style={[styles.freezeBanner, { backgroundColor: colors.skySoft, borderColor: colors.sky + '55' }]}>
            <SnowflakeIcon size={14} color={colors.sky} />
            <Text style={[styles.freezeBannerText, { color: colors.sky }]}>
              Streak Freeze active for this day
            </Text>
          </View>
        )}

        {/* 7-Day Date Strip */}
        <View style={styles.weekStrip}>
          {weekKeys.map(dateKeyStr => {
            const d = parseDateKey(dateKeyStr);
            const isSelected = dateKeyStr === selectedDate;
            const isToday = dateKeyStr === todayStr;
            const dayFrozen = frozenDates.includes(dateKeyStr);
            let dayTotal = 0;
            let dayDone = 0;
            for (let i = 0; i < habits.length; i++) {
              if (!isHabitScheduledOnDate(habitSchedules[habits[i].id], dateKeyStr)) continue;
              dayTotal++;
              const log = logIndex.byHabitAndDate.get(logCompositeKey(habits[i].id, dateKeyStr));
              if (log && log.completedCount >= habits[i].targetCount) dayDone++;
            }
            const allDone = dayTotal > 0 && dayDone === dayTotal;
            const someDone = dayDone > 0 && !allDone;

            return (
              <SpringPressable
                key={dateKeyStr}
                style={{ flex: 1 }}
                haptic
                onPress={() => setSelectedDate(dateKeyStr)}
                contentStyle={[
                  styles.dayCell,
                  {
                    backgroundColor: isSelected ? colors.accent : colors.card,
                    borderColor: isSelected ? colors.accent : isToday ? colors.borderStrong : colors.border,
                  },
                ]}
              >
                <Text
                  style={[
                    styles.dayLabel,
                    { color: isSelected ? colors.textOnAccent : colors.textSubtle },
                  ]}
                >
                  {WEEKDAY_SHORT[d.getDay()]}
                </Text>
                <Text
                  style={[
                    styles.dayNumber,
                    Typography.tabularNums,
                    {
                      color: isSelected
                        ? colors.textOnAccent
                        : isToday
                          ? colors.accent
                          : colors.textPrimary,
                    },
                  ]}
                >
                  {d.getDate()}
                </Text>
                <View
                  style={[
                    styles.dayDot,
                    {
                      backgroundColor: dayFrozen
                        ? colors.sky
                        : allDone
                          ? isSelected
                            ? colors.textOnAccent
                            : colors.accent
                          : someDone
                            ? colors.amber
                            : isSelected
                              ? 'rgba(255,255,255,0.45)'
                              : colors.surfaceMuted,
                    },
                  ]}
                />
              </SpringPressable>
            );
          })}
        </View>

        {/* Bento Summary Grid */}
        <View style={styles.bentoGrid}>
          {/* Left Hero Tile: Completion Ring */}
          <View
            style={[
              styles.bentoHero,
              { backgroundColor: colors.card, borderColor: colors.border },
            ]}
          >
            <View style={styles.bentoHeroTop}>
              <Text style={[styles.bentoKicker, Typography.kicker, { color: colors.textMuted }]}>
                {isViewingToday ? 'DAILY GOAL' : 'DAY GOAL'}
              </Text>
              <View style={styles.bentoCountRow}>
                <OdometerText
                  value={completedCount}
                  style={[styles.bentoCount, { color: colors.textPrimary }]}
                />
                <Text style={[styles.bentoCountSub, Typography.tabularNums, { color: colors.textSubtle }]}>
                  /{totalScheduled}
                </Text>
              </View>
            </View>

            <View style={styles.heroRingWrap}>
              <ProgressRing
                progress={progress}
                size={84}
                strokeWidth={8}
                color={progress === 1 && totalScheduled > 0 ? colors.mint : colors.accent}
                trackColor={colors.surfaceMuted}
                label={`${Math.round(progress * 100)}%`}
                labelSize={17}
              />
            </View>

            <View style={[styles.barBg, { backgroundColor: colors.surfaceMuted }]}>
              <Animated.View
                style={[
                  styles.barFill,
                  {
                    backgroundColor: progress === 1 && totalScheduled > 0 ? colors.mint : colors.accent,
                    width: barAnim.interpolate({
                      inputRange: [0, 1],
                      outputRange: ['0%', '100%'],
                      extrapolate: 'clamp',
                    }),
                  },
                ]}
              />
            </View>
          </View>

          {/* Right Stacked Bento Tiles */}
          <View style={styles.bentoRightCol}>
            {/* Top Mini Tile: Streak + 7d Rate */}
            <View
              style={[
                styles.bentoMini,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <View style={styles.miniTopRow}>
                <View style={[styles.miniIconBadge, { backgroundColor: colors.amberSoft }]}>
                  <FlameIcon size={14} color={colors.amber} />
                </View>
                <Text style={[styles.bentoKicker, { color: colors.textMuted }]}>STREAK</Text>
              </View>
              <View style={styles.miniMetricRow}>
                <OdometerText
                  value={topStreak}
                  suffix="d"
                  style={[styles.miniBig, { color: colors.textPrimary }]}
                />
                <View style={[styles.ratePill, { backgroundColor: colors.mintSoft }]}>
                  <Text style={[styles.ratePillText, Typography.tabularNums, { color: colors.mint }]}>
                    {weekRate}% 7d
                  </Text>
                </View>
              </View>
            </View>

            {/* Bottom Mini Tile: Focus + Mood */}
            <View style={styles.bentoSplitRow}>
              <SpringPressable
                style={{ flex: 1 }}
                haptic
                onPress={() => router.push('/(tabs)/focus')}
                contentStyle={[
                  styles.bentoMicro,
                  { backgroundColor: colors.card, borderColor: colors.border },
                ]}
              >
                <FocusIcon size={15} color={colors.accent} />
                <OdometerText
                  value={focusMinutesToday}
                  suffix="m"
                  style={[styles.microValue, { color: colors.textPrimary }]}
                />
                <Text style={[styles.microLabel, { color: colors.textMuted }]}>Focus</Text>
              </SpringPressable>

              <SpringPressable
                style={{ flex: 1 }}
                haptic
                onPress={() => setShowMoodPanel(v => !v)}
                contentStyle={[
                  styles.bentoMicro,
                  {
                    backgroundColor: showMoodPanel ? colors.cardElevated : colors.card,
                    borderColor: currentMoodMeta ? currentMoodMeta.color + '66' : colors.border,
                  },
                ]}
              >
                <Text style={styles.microEmoji}>{currentMoodMeta ? currentMoodMeta.emoji : '◎'}</Text>
                <Text style={[styles.microValue, { color: colors.textPrimary }]} numberOfLines={1}>
                  {currentMoodMeta ? currentMoodMeta.label : 'Mood'}
                </Text>
                <Text style={[styles.microLabel, { color: colors.textMuted }]}>Check-in</Text>
              </SpringPressable>
            </View>
          </View>
        </View>

        {/* Expandable Mood & Reflection Panel */}
        {showMoodPanel && (
          <View style={[styles.bentoCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.cardHeaderRow}>
              <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>Daily Check-in</Text>
              <TouchableOpacity onPress={() => setShowMoodPanel(false)}>
                <Text style={[styles.cardAction, { color: colors.textMuted }]}>Done</Text>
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
                      {
                        backgroundColor: selected ? m.color + '20' : colors.surfaceMuted,
                        borderColor: selected ? m.color : colors.border,
                      },
                    ]}
                    onPress={() => {
                      setDailyMood(selectedDate, m.key);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                    }}
                  >
                    <Text style={styles.moodEmoji}>{m.emoji}</Text>
                    <Text
                      style={[
                        styles.moodLabel,
                        { color: selected ? m.color : colors.textMuted },
                      ]}
                    >
                      {m.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
            <TextInput
              style={[
                styles.noteInput,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
              placeholder="Capture a quick win or reflection..."
              placeholderTextColor={colors.textSubtle}
              value={reflection?.note ?? ''}
              onChangeText={txt => setDailyNote(selectedDate, txt)}
              multiline
            />
          </View>
        )}

        {/* AI Coach Bento Strip */}
        {habits.length > 0 && (
          <View
            style={[
              styles.bentoCard,
              { backgroundColor: colors.card, borderColor: colors.purple + '44' },
            ]}
          >
            <View style={styles.cardHeaderRow}>
              <View style={styles.aiTitleRow}>
                <SparklesIcon size={15} color={colors.purple} />
                <Text style={[styles.aiLabel, { color: colors.purple }]}>AI COACH</Text>
              </View>
              <TouchableOpacity
                onPress={handleGetNudge}
                disabled={aiLoading}
                style={[styles.aiRefreshBtn, { backgroundColor: colors.purpleSoft }]}
                activeOpacity={0.8}
              >
                {aiLoading ? (
                  <ActivityIndicator size="small" color={colors.purple} />
                ) : (
                  <Text style={[styles.aiRefreshText, { color: colors.purple }]}>
                    {nudge ? 'Refresh' : 'Get tip'}
                  </Text>
                )}
              </TouchableOpacity>
            </View>
            {nudgeError ? (
              <Text style={[styles.aiError, { color: colors.rose }]}>{nudgeError}</Text>
            ) : nudge ? (
              <Text style={[styles.aiBody, { color: colors.textSecondary }]}>{nudge.content}</Text>
            ) : (
              <Text style={[styles.aiPlaceholder, { color: colors.textMuted }]}>
                Tap "Get tip" for a personalized nudge based on your streaks.
              </Text>
            )}
          </View>
        )}

        {/* Routines Header + Search + Filters */}
        <View style={styles.sectionHeaderRow}>
          <Text style={[styles.sectionHeading, { color: colors.textPrimary }]}>Routines</Text>
          <View style={styles.sectionRight}>
            <TouchableOpacity
              style={[
                styles.scheduleToggle,
                {
                  backgroundColor: showAllDays ? colors.accentSoft : colors.surfaceMuted,
                  borderColor: showAllDays ? colors.accent : colors.border,
                },
              ]}
              onPress={() => setShowAllDays(v => !v)}
            >
              <Text
                style={[
                  styles.scheduleToggleText,
                  { color: showAllDays ? colors.accent : colors.textMuted },
                ]}
              >
                {showAllDays ? 'All habits' : 'Scheduled'}
              </Text>
            </TouchableOpacity>
            <View style={[styles.countPill, { backgroundColor: colors.surfaceMuted }]}>
              <Text style={[styles.countPillText, { color: colors.textSecondary }]}>
                {habits.length}/{MAX_HABITS}
              </Text>
            </View>
          </View>
        </View>

        {habits.length > 0 && (
          <>
            <View
              style={[
                styles.searchBox,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <SearchIcon size={15} color={colors.textSubtle} />
              <TextInput
                style={[styles.searchInput, { color: colors.textPrimary }]}
                placeholder="Search routines..."
                placeholderTextColor={colors.textSubtle}
                value={searchQuery}
                onChangeText={setSearchQuery}
              />
            </View>

            <View style={styles.filterRow}>
              {(['all', 'remaining', 'done'] as HabitFilter[]).map(tab => {
                const active = filter === tab;
                const remainingCount = Math.max(0, totalScheduled - completedCount);
                const label =
                  tab === 'all'
                    ? `All (${showAllDays ? habits.length : totalScheduled})`
                    : tab === 'remaining'
                      ? `Left (${remainingCount})`
                      : `Done (${completedCount})`;
                return (
                  <TouchableOpacity
                    key={tab}
                    style={[
                      styles.filterChip,
                      {
                        backgroundColor: active ? colors.accent : colors.card,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                    onPress={() => setFilter(tab)}
                    activeOpacity={0.75}
                  >
                    <Text
                      style={[
                        styles.filterChipText,
                        { color: active ? colors.textOnAccent : colors.textMuted },
                      ]}
                    >
                      {label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </>
        )}

        {/* Empty States */}
        {habits.length === 0 && (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>Build your daily stack</Text>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Tap + to pick a template or craft your first routine.
            </Text>
            <TouchableOpacity
              style={[styles.emptyCta, { backgroundColor: colors.accent }]}
              onPress={() => router.push('/habit-modal')}
              activeOpacity={0.85}
            >
              <PlusIcon size={16} color={colors.textOnAccent} />
              <Text style={[styles.emptyCtaText, { color: colors.textOnAccent }]}>Add First Habit</Text>
            </TouchableOpacity>
          </View>
        )}

        {habits.length > 0 && routineGroups.length === 0 && (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>
              {filter === 'remaining' ? 'All clear' : 'No matching routines'}
            </Text>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              {filter === 'remaining'
                ? 'Every scheduled habit is checked off.'
                : 'Try switching filters or showing all habits.'}
            </Text>
          </View>
        )}

        {/* Collapsible Time-of-Day Routine Sections */}
        {routineGroups.map(group => {
          const isCollapsed = Boolean(collapsedRoutines[group.key]);
          const sectionColor =
            group.key === 'morning'
              ? colors.amber
              : group.key === 'afternoon'
                ? colors.sky
                : group.key === 'evening'
                  ? colors.purple
                  : colors.accent;

          return (
            <View key={group.key} style={styles.routineGroup}>
              <TouchableOpacity
                style={styles.routineHeader}
                onPress={() => toggleRoutineSection(group.key)}
                activeOpacity={0.75}
              >
                <View style={styles.routineHeaderLeft}>
                  <View style={[styles.routineIconWrap, { backgroundColor: sectionColor + '1E' }]}>
                    <RoutineIcon routine={group.key} color={sectionColor} />
                  </View>
                  <Text style={[styles.routineTitle, { color: colors.textPrimary }]}>{group.label}</Text>
                  <View style={[styles.routineBadge, { backgroundColor: colors.surfaceMuted }]}>
                    <Text style={[styles.routineBadgeText, { color: colors.textMuted }]}>
                      {group.done}/{group.items.length}
                    </Text>
                  </View>
                </View>
                {isCollapsed ? (
                  <ChevronRightIcon size={16} color={colors.textMuted} />
                ) : (
                  <ChevronDownIcon size={16} color={colors.textMuted} />
                )}
              </TouchableOpacity>

              {!isCollapsed &&
                group.items.map(habit => (
                  <HabitCard
                    key={habit.id}
                    habit={habit}
                    log={dayLogs.get(habit.id)}
                    streak={streaks.get(habit.id) ?? 0}
                    category={habitCategories[habit.id]}
                    schedule={habitSchedules[habit.id]}
                    isScheduledToday={isHabitScheduledOnDate(habitSchedules[habit.id], selectedDate)}
                    onLog={() => handleLog(habit.id)}
                    onUnlog={() => handleUnlog(habit.id)}
                    onFocus={() => handleFocus(habit.id)}
                    onEdit={() => handleEdit(habit.id)}
                    onLongPress={() => handleEdit(habit.id)}
                    onDelete={() => handleDelete(habit.id, habit.name)}
                  />
                ))}
            </View>
          );
        })}

        <View style={{ height: 112 }} />
      </ScrollView>

      <CelebrationOverlay
        visible={allDoneOverlay}
        title="Perfect Day"
        subtitle="Every scheduled habit completed. Keep your momentum locked in."
        buttonLabel="Done"
        onDismiss={() => setAllDoneOverlay(false)}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  container: {
    paddingHorizontal: Spacing.md,
    paddingTop: Platform.OS === 'android' ? 16 : 12,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
    gap: 12,
  },
  dateKicker: {
    fontSize: 12,
    fontWeight: '600',
    letterSpacing: 0.4,
    marginBottom: 2,
  },
  greeting: {
    fontSize: 26,
    fontWeight: '700',
    letterSpacing: -0.7,
  },
  headerActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  todayPill: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  todayPillText: {
    fontSize: 12.5,
    fontWeight: '600',
  },
  addBtn: {
    width: 38,
    height: 38,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.soft,
  },
  freezeBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    marginBottom: Spacing.sm + 4,
  },
  freezeBannerText: {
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
    paddingVertical: 9,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 4,
  },
  dayLabel: {
    fontSize: 11,
    fontWeight: '600',
  },
  dayNumber: {
    fontSize: 14.5,
    fontWeight: '700',
  },
  dayDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  bentoGrid: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: Spacing.md,
  },
  bentoHero: {
    flex: 1.08,
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 14,
    justifyContent: 'space-between',
    ...Shadows.card,
  },
  bentoHeroTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  bentoCountRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  bentoKicker: {
    fontSize: 11,
    fontWeight: '600',
    letterSpacing: 0.4,
  },
  bentoCount: {
    fontSize: 16,
    fontWeight: '700',
  },
  bentoCountSub: {
    fontSize: 13,
    fontWeight: '500',
  },
  heroRingWrap: {
    alignItems: 'center',
    marginVertical: 10,
  },
  barBg: {
    height: 6,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  bentoRightCol: {
    flex: 1,
    gap: 10,
  },
  bentoMini: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 13,
    gap: 8,
    ...Shadows.card,
  },
  miniTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  miniIconBadge: {
    width: 24,
    height: 24,
    borderRadius: concentricRadius(Radii.xl, 13),
    alignItems: 'center',
    justifyContent: 'center',
  },
  miniMetricRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  miniBig: {
    fontSize: 22,
    fontWeight: '700',
    letterSpacing: -0.5,
  },
  ratePill: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: Radii.pill,
  },
  ratePillText: {
    fontSize: 11,
    fontWeight: '600',
  },
  bentoSplitRow: {
    flex: 1,
    flexDirection: 'row',
    gap: 10,
  },
  bentoMicro: {
    flex: 1,
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: 10,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    ...Shadows.card,
  },
  microEmoji: {
    fontSize: 15,
  },
  microValue: {
    fontSize: 14,
    fontWeight: '700',
    letterSpacing: -0.2,
  },
  microLabel: {
    fontSize: 11,
    fontWeight: '500',
  },
  bentoCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  cardTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  cardAction: {
    fontSize: 12,
    fontWeight: '700',
  },
  moodRow: {
    flexDirection: 'row',
    gap: 6,
  },
  moodChip: {
    flex: 1,
    alignItems: 'center',
    paddingVertical: 8,
    borderRadius: Radii.sm,
    borderWidth: 1,
    gap: 2,
  },
  moodEmoji: {
    fontSize: 18,
  },
  moodLabel: {
    fontSize: 10,
    fontWeight: '700',
  },
  noteInput: {
    marginTop: 10,
    borderRadius: Radii.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
    fontSize: 13,
    minHeight: 54,
  },
  aiTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  aiLabel: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.9,
  },
  aiRefreshBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  aiRefreshText: {
    fontSize: 11,
    fontWeight: '800',
  },
  aiBody: {
    fontSize: 13.5,
    lineHeight: 20,
  },
  aiPlaceholder: {
    fontSize: 13,
    lineHeight: 19,
  },
  aiError: {
    fontSize: 13,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  sectionHeading: {
    fontSize: 18,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  sectionRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  scheduleToggle: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  scheduleToggleText: {
    fontSize: 11,
    fontWeight: '800',
  },
  countPill: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  countPillText: {
    fontSize: 11,
    fontWeight: '800',
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    height: 42,
    marginBottom: 10,
  },
  searchInput: {
    flex: 1,
    fontSize: 14,
    fontWeight: '600',
  },
  filterRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.md,
  },
  filterChip: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.pill,
    borderWidth: 1,
    alignItems: 'center',
  },
  filterChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  emptyCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    alignItems: 'center',
    gap: 8,
    marginTop: 6,
  },
  emptyTitle: {
    fontSize: 16,
    fontWeight: '800',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    lineHeight: 19,
  },
  emptyCta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 18,
    paddingVertical: 11,
    borderRadius: Radii.pill,
    marginTop: 6,
  },
  emptyCtaText: {
    fontSize: 13,
    fontWeight: '800',
  },
  routineGroup: {
    marginBottom: 12,
  },
  routineHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 8,
    marginBottom: 4,
  },
  routineHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  routineIconWrap: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  routineTitle: {
    fontSize: 14.5,
    fontWeight: '600',
    letterSpacing: -0.1,
  },
  routineBadge: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  routineBadgeText: {
    fontSize: 11,
    fontWeight: '600',
  },
});
