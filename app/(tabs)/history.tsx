import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useStore } from '../../src/store';
import { Radii, Spacing, Typography } from '../../src/theme';
import { useTheme } from '../../src/useTheme';
import OdometerText from '../../src/components/motion/OdometerText';
import { MOOD_OPTIONS } from '../../src/types';
import ConsistencyChart from '../../src/components/ConsistencyChart';
import { SparklesIcon } from '../../src/components/Icons';
import { dateKey, parseDateKey, todayKey } from '../../src/date';
import {
  buildLogIndex,
  computeAverageCompletion,
  computeBestStreakFromSet,
  computeStreakFromSet,
  countCompletedDaysInWindow,
} from '../../src/stats';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

function formatDateHeading(dateStr: string, iso?: string): string {
  const todayStr = todayKey();
  if (dateStr === todayStr) return 'Today';
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateStr === dateKey(yesterday)) return 'Yesterday';
  const d = iso ? new Date(iso) : parseDateKey(dateStr);
  return d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export default function HistoryScreen() {
  const { colors } = useTheme();
  const habits = useStore(s => s.habits);
  const logs = useStore(s => s.logs);
  const focusSessions = useStore(s => s.focusSessions);
  const dailyReflections = useStore(s => s.dailyReflections);
  const fetchAIInsight = useStore(s => s.fetchAIInsight);
  const aiInsights = useStore(s => s.aiInsights);
  const aiLoading = useStore(s => s.aiLoading);

  const [summaryError, setSummaryError] = useState<string | null>(null);

  const weeklyInsight = useMemo(
    () => aiInsights.find(i => i.type === 'weekly_summary'),
    [aiInsights],
  );
  const monthlyInsight = useMemo(
    () => aiInsights.find(i => i.type === 'monthly_summary'),
    [aiInsights],
  );

  const logIndex = useMemo(() => buildLogIndex(logs), [logs]);
  const todayStr = todayKey();

  const {
    globalCurrentStreak,
    globalBestStreak,
    sevenDayAverage,
    totalFocusMinutes,
    weekdayCounts,
    bestDayLabel,
    habitBreakdown,
    sections,
  } = useMemo(() => {
    let bestCurrent = 0;
    let bestOverall = 0;
    const habitMap = new Map(habits.map(h => [h.id, h]));

    const breakdown = habits
      .map(h => {
        const dates = logIndex.completedByHabit.get(h.id);
        const currentStreak = computeStreakFromSet(dates, todayStr);
        const bestStreak = computeBestStreakFromSet(dates);
        const completed30 = countCompletedDaysInWindow(dates, 30, todayStr);
        if (currentStreak > bestCurrent) bestCurrent = currentStreak;
        if (bestStreak > bestOverall) bestOverall = bestStreak;
        return {
          habit: h,
          currentStreak,
          bestStreak,
          rate30: Math.round((completed30 / 30) * 100),
          completed30,
        };
      })
      .sort((a, b) => b.rate30 - a.rate30 || b.currentStreak - a.currentStreak);

    const wCounts = [0, 0, 0, 0, 0, 0, 0];
    const completedLogs = logs
      .filter(l => l.fullyCompletedAt)
      .sort((a, b) => (b.fullyCompletedAt! > a.fullyCompletedAt! ? 1 : -1));

    const grouped = new Map<
      string,
      (typeof completedLogs[number] & { habit: typeof habits[number] | undefined })[]
    >();
    for (let i = 0; i < completedLogs.length; i++) {
      const l = completedLogs[i];
      wCounts[parseDateKey(l.date).getDay()]++;
      let bucket = grouped.get(l.date);
      if (!bucket) {
        bucket = [];
        grouped.set(l.date, bucket);
      }
      bucket.push({ ...l, habit: habitMap.get(l.habitId) });
    }

    let maxW = 0;
    let bestIdx = 0;
    wCounts.forEach((c, idx) => {
      if (c > maxW) {
        maxW = c;
        bestIdx = idx;
      }
    });

    const focusTotal = focusSessions.reduce((acc, s) => acc + s.minutes, 0);

    return {
      globalCurrentStreak: bestCurrent,
      globalBestStreak: bestOverall,
      sevenDayAverage: computeAverageCompletion(habits, logIndex, 7, todayStr),
      totalFocusMinutes: focusTotal,
      weekdayCounts: wCounts,
      bestDayLabel: maxW > 0 ? WEEKDAYS[bestIdx] : '—',
      habitBreakdown: breakdown,
      sections: Array.from(grouped.entries()).slice(0, 7),
    };
  }, [habits, logs, focusSessions, logIndex, todayStr]);

  const maxWeekdayCount = Math.max(1, ...weekdayCounts);

  const recentReflections = useMemo(
    () =>
      Object.entries(dailyReflections)
        .filter(([, r]) => r.mood || r.note?.trim())
        .sort(([a], [b]) => (b > a ? 1 : -1))
        .slice(0, 5),
    [dailyReflections],
  );

  const handleFetchSummary = async (type: 'weekly_summary' | 'monthly_summary') => {
    setSummaryError(null);
    try {
      await fetchAIInsight(type);
    } catch (e) {
      const msg = e instanceof Error && e.message ? e.message : '';
      setSummaryError(msg || 'Could not reach AI service. Try again later.');
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>PERFORMANCE & ANALYTICS</Text>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Insights</Text>

        {/* Bento KPI Grid (2x2) */}
        <View style={styles.kpiGrid}>
          <View style={[styles.kpiTile, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>CURRENT STREAK</Text>
            <OdometerText value={globalCurrentStreak} suffix="d" style={[styles.kpiValue, { color: colors.accent }]} />
          </View>
          <View style={[styles.kpiTile, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>BEST STREAK</Text>
            <OdometerText value={globalBestStreak} suffix="d" style={[styles.kpiValue, { color: colors.amber }]} />
          </View>
          <View style={[styles.kpiTile, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>7-DAY RATE</Text>
            <OdometerText value={sevenDayAverage} suffix="%" style={[styles.kpiValue, { color: colors.mint }]} />
          </View>
          <View style={[styles.kpiTile, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.kpiLabel, { color: colors.textMuted }]}>FOCUS TIME</Text>
            <OdometerText value={totalFocusMinutes} suffix="m" style={[styles.kpiValue, { color: colors.purple }]} />
          </View>
        </View>

        {/* 28-Day Consistency Chart */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.cardHeader}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>28-Day Consistency</Text>
            <Text style={[styles.cardSub, { color: colors.textMuted }]}>Best day: {bestDayLabel}</Text>
          </View>
          <ConsistencyChart habits={habits} logIndex={logIndex} />
        </View>

        {/* Weekday Distribution Bar Chart */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.cardTitle, { color: colors.textPrimary, marginBottom: 14 }]}>
            Completions by Weekday
          </Text>
          <View style={styles.barsRow}>
            {weekdayCounts.map((count, idx) => {
              const heightPct = Math.max(8, Math.round((count / maxWeekdayCount) * 100));
              const isPeak = count > 0 && count === maxWeekdayCount;
              return (
                <View key={WEEKDAYS[idx]} style={styles.barCol}>
                  <Text style={[styles.barNum, { color: colors.textMuted }]}>{count}</Text>
                  <View style={[styles.barTrack, { backgroundColor: colors.surfaceMuted }]}>
                    <View
                      style={[
                        styles.barFill,
                        {
                          height: `${heightPct}%`,
                          backgroundColor: isPeak ? colors.accent : colors.purple,
                        },
                      ]}
                    />
                  </View>
                  <Text style={[styles.barLabel, { color: isPeak ? colors.accent : colors.textSubtle }]}>
                    {WEEKDAYS[idx]}
                  </Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* AI Summaries */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.purple + '44' }]}>
          <View style={styles.aiHeader}>
            <SparklesIcon size={15} color={colors.purple} />
            <Text style={[styles.cardTitle, { color: colors.textPrimary }]}>AI Reflections</Text>
          </View>
          {summaryError && <Text style={[styles.errorText, { color: colors.rose }]}>{summaryError}</Text>}

          {(
            [
              { type: 'weekly_summary' as const, title: 'Weekly Report', insight: weeklyInsight },
              { type: 'monthly_summary' as const, title: 'Monthly Report', insight: monthlyInsight },
            ]
          ).map(block => (
            <View
              key={block.type}
              style={[styles.aiBlock, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            >
              <View style={styles.aiBlockHeader}>
                <Text style={[styles.aiBlockTitle, { color: colors.textPrimary }]}>{block.title}</Text>
                <TouchableOpacity
                  style={[styles.genBtn, { backgroundColor: colors.purpleSoft }]}
                  onPress={() => handleFetchSummary(block.type)}
                  disabled={aiLoading}
                >
                  {aiLoading ? (
                    <ActivityIndicator size="small" color={colors.purple} />
                  ) : (
                    <Text style={[styles.genBtnText, { color: colors.purple }]}>
                      {block.insight ? 'Refresh' : 'Generate'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
              <Text style={[styles.aiContent, { color: block.insight ? colors.textSecondary : colors.textMuted }]}>
                {block.insight?.content ?? `Tap Generate for an AI ${block.title.toLowerCase()}.`}
              </Text>
            </View>
          ))}
        </View>

        {/* 30-Day Habit Leaderboard */}
        {habitBreakdown.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary, marginBottom: 10 }]}>
              30-Day Breakdown
            </Text>
            {habitBreakdown.map(item => (
              <View key={item.habit.id} style={[styles.leaderRow, { borderBottomColor: colors.border }]}>
                <Text style={styles.leaderIcon}>{item.habit.icon}</Text>
                <View style={{ flex: 1 }}>
                  <Text style={[styles.leaderName, { color: colors.textPrimary }]} numberOfLines={1}>
                    {item.habit.name}
                  </Text>
                  <Text style={[styles.leaderMeta, { color: colors.textMuted }]}>
                    Current {item.currentStreak}d · Best {item.bestStreak}d
                  </Text>
                </View>
                <View style={[styles.rateBadge, { backgroundColor: item.habit.color + '20' }]}>
                  <Text style={[styles.rateBadgeText, Typography.tabularNums, { color: item.habit.color }]}>
                    {item.rate30}%
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* Recent Mood Reflections */}
        {recentReflections.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary, marginBottom: 10 }]}>
              Recent Check-ins
            </Text>
            {recentReflections.map(([dateStr, r]) => {
              const moodMeta = MOOD_OPTIONS.find(m => m.key === r.mood);
              return (
                <View key={dateStr} style={[styles.refRow, { borderBottomColor: colors.border }]}>
                  <Text style={styles.refEmoji}>{moodMeta?.emoji ?? '◎'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.refDate, { color: colors.textPrimary }]}>
                      {formatDateHeading(dateStr)}
                      {moodMeta ? ` · ${moodMeta.label}` : ''}
                    </Text>
                    {Boolean(r.note?.trim()) && (
                      <Text style={[styles.refNote, { color: colors.textMuted }]}>{r.note}</Text>
                    )}
                  </View>
                </View>
              );
            })}
          </View>
        )}

        {/* Recent Activity Log */}
        {sections.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.cardTitle, { color: colors.textPrimary, marginBottom: 10 }]}>
              Activity Log
            </Text>
            {sections.map(([dateStr, items]) => (
              <View key={dateStr} style={styles.logGroup}>
                <Text style={[styles.logDate, { color: colors.textMuted }]}>
                  {formatDateHeading(dateStr, items[0]?.fullyCompletedAt)}
                </Text>
                {items.map(l => (
                  <View key={l.id} style={styles.logItem}>
                    <Text style={styles.logIcon}>{l.habit?.icon ?? '✓'}</Text>
                    <Text style={[styles.logName, { color: colors.textPrimary }]} numberOfLines={1}>
                      {l.habit?.name ?? 'Habit'}
                    </Text>
                    <Text style={[styles.logTime, { color: colors.textSubtle }]}>
                      {l.fullyCompletedAt ? formatTime(l.fullyCompletedAt) : ''}
                    </Text>
                  </View>
                ))}
              </View>
            ))}
          </View>
        )}

        <View style={{ height: 112 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1 },
  container: {
    paddingHorizontal: Spacing.md,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  kicker: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1,
    marginBottom: 2,
  },
  title: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.7,
    marginBottom: Spacing.md,
  },
  kpiGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 12,
  },
  kpiTile: {
    width: '48.4%',
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
  },
  kpiLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
  },
  kpiValue: {
    fontSize: 26,
    fontWeight: '900',
    letterSpacing: -0.6,
    marginTop: 4,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 14,
  },
  cardTitle: {
    fontSize: 15,
    fontWeight: '800',
  },
  cardSub: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  barsRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    height: 110,
    gap: 8,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: 5,
  },
  barNum: {
    fontSize: 10,
    fontWeight: '800',
  },
  barTrack: {
    width: '100%',
    flex: 1,
    borderRadius: 6,
    justifyContent: 'flex-end',
    overflow: 'hidden',
  },
  barFill: {
    width: '100%',
    borderRadius: 6,
  },
  barLabel: {
    fontSize: 10.5,
    fontWeight: '800',
  },
  aiHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 10,
  },
  errorText: {
    fontSize: 12.5,
    marginBottom: 8,
  },
  aiBlock: {
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 12,
    marginTop: 8,
  },
  aiBlockHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  aiBlockTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  genBtn: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  genBtnText: {
    fontSize: 11,
    fontWeight: '800',
  },
  aiContent: {
    fontSize: 13,
    lineHeight: 19,
  },
  leaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  leaderIcon: { fontSize: 19 },
  leaderName: { fontSize: 14, fontWeight: '800' },
  leaderMeta: { fontSize: 11.5, marginTop: 1 },
  rateBadge: {
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  rateBadgeText: {
    fontSize: 12,
    fontWeight: '900',
  },
  refRow: {
    flexDirection: 'row',
    gap: 10,
    paddingVertical: 9,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  refEmoji: { fontSize: 20 },
  refDate: { fontSize: 13, fontWeight: '800' },
  refNote: { fontSize: 12.5, marginTop: 2, lineHeight: 18 },
  logGroup: { marginBottom: 10 },
  logDate: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.6,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  logItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingVertical: 4,
  },
  logIcon: { fontSize: 15 },
  logName: { flex: 1, fontSize: 13.5, fontWeight: '700' },
  logTime: { fontSize: 11.5, fontWeight: '600' },
});
