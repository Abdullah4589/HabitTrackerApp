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
import { Colors, Radii, Shadows, Spacing } from '../../src/theme';
import { MOOD_OPTIONS } from '../../src/types';
import ConsistencyChart from '../../src/components/ConsistencyChart';
import { dateKey, parseDateKey, todayKey } from '../../src/date';
import {
  buildLogIndex,
  computeAverageCompletion,
  computeBestStreakFromSet,
  computeStreakFromSet,
  countCompletedDaysInWindow,
} from '../../src/stats';

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const BAR_COLORS = ['#FF6B6B', '#F59E0B', '#10B981', '#0EA5E9', '#8B5CF6', '#EC4899', '#14B8A6'];

function formatDateHeading(dateStr: string, iso?: string): string {
  const todayStr = todayKey();
  if (dateStr === todayStr) return 'Today';
  const yesterday = new Date();
  yesterday.setDate(yesterday.getDate() - 1);
  if (dateStr === dateKey(yesterday)) return 'Yesterday';
  const d = iso ? new Date(iso) : parseDateKey(dateStr);
  return d.toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' });
}

function formatTime(iso: string): string {
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true });
}

export default function HistoryScreen() {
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

    const breakdown = habits.map(h => {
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
    }).sort((a, b) => b.rate30 - a.rate30 || b.currentStreak - a.currentStreak);

    const wCounts = [0, 0, 0, 0, 0, 0, 0];
    const completedLogs = logs
      .filter(l => l.fullyCompletedAt)
      .sort((a, b) => (b.fullyCompletedAt! > a.fullyCompletedAt! ? 1 : -1));

    const grouped = new Map<string, (typeof completedLogs[number] & { habit: typeof habits[number] | undefined })[]>();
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

    const sectionList = Array.from(grouped.entries()).map(([date, data]) => ({
      date,
      title: formatDateHeading(date, data[0]?.fullyCompletedAt),
      data,
    }));

    return {
      globalCurrentStreak: bestCurrent,
      globalBestStreak: bestOverall,
      sevenDayAverage: computeAverageCompletion(habits, logIndex, 7, todayStr),
      totalFocusMinutes: focusSessions.reduce((acc, s) => acc + s.minutes, 0),
      weekdayCounts: wCounts,
      bestDayLabel: maxW > 0 ? WEEKDAYS[bestIdx] : '—',
      habitBreakdown: breakdown,
      sections: sectionList,
    };
  }, [habits, logs, focusSessions, logIndex, todayStr]);

  const maxWeekdayCount = Math.max(1, ...weekdayCounts);

  const moodSummary = useMemo(() => {
    const counts: Record<string, number> = {};
    Object.values(dailyReflections).forEach(r => {
      if (r.mood) counts[r.mood] = (counts[r.mood] ?? 0) + 1;
    });
    return MOOD_OPTIONS.map(m => ({ ...m, count: counts[m.key] ?? 0 })).filter(m => m.count > 0);
  }, [dailyReflections]);

  const handleGenerateSummary = async (type: 'weekly_summary' | 'monthly_summary') => {
    setSummaryError(null);
    try {
      await fetchAIInsight(type);
    } catch (e) {
      const message = e instanceof Error && e.message ? e.message : '';
      setSummaryError(message || 'Could not reach AI service. Try again later.');
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>Insights & History 📊</Text>
        <Text style={styles.subtitle}>Celebrate every streak, focus minute, and milestone.</Text>

        {/* Colorful Stats Grid */}
        <View style={styles.statsGrid}>
          <View style={[styles.statCard, { backgroundColor: Colors.peachSoft }]}>
            <Text style={styles.statEmoji}>🔥</Text>
            <Text style={[styles.statNum, { color: Colors.accentBright }]}>{globalCurrentStreak}d</Text>
            <Text style={styles.statLabel}>Top Streak</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: Colors.butterSoft }]}>
            <Text style={styles.statEmoji}>👑</Text>
            <Text style={[styles.statNum, { color: Colors.amber }]}>{globalBestStreak}d</Text>
            <Text style={styles.statLabel}>Best Ever</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: Colors.mintSoft }]}>
            <Text style={styles.statEmoji}>📈</Text>
            <Text style={[styles.statNum, { color: Colors.mint }]}>{sevenDayAverage}%</Text>
            <Text style={styles.statLabel}>7-Day Avg</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: Colors.lavenderSoft }]}>
            <Text style={styles.statEmoji}>⏱</Text>
            <Text style={[styles.statNum, { color: Colors.purple }]}>{totalFocusMinutes}m</Text>
            <Text style={styles.statLabel}>Focused</Text>
          </View>
        </View>

        {/* Best Day of Week Chart */}
        <View style={styles.card}>
          <View style={styles.cardHeaderRow}>
            <View>
              <Text style={styles.sectionTitle}>Best Day of Week</Text>
              <Text style={styles.sectionSub}>Total completed check-ins by weekday</Text>
            </View>
            <View style={styles.bestDayBadge}>
              <Text style={styles.bestDayText}>⭐ {bestDayLabel}</Text>
            </View>
          </View>
          <View style={styles.barChartRow}>
            {WEEKDAYS.map((day, idx) => {
              const count = weekdayCounts[idx];
              const pct = Math.max(8, Math.round((count / maxWeekdayCount) * 100));
              return (
                <View key={day} style={styles.barCol}>
                  <Text style={styles.barCount}>{count > 0 ? count : ''}</Text>
                  <View style={styles.barTrack}>
                    <View
                      style={[
                        styles.barColFill,
                        {
                          height: `${count > 0 ? pct : 6}%`,
                          backgroundColor: count > 0 ? BAR_COLORS[idx] : Colors.surfaceMuted,
                        },
                      ]}
                    />
                  </View>
                  <Text style={styles.barDay}>{day}</Text>
                </View>
              );
            })}
          </View>
        </View>

        {/* Mood Summary */}
        {moodSummary.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Mood Snapshot</Text>
            <Text style={styles.sectionSub}>How you've been feeling across check-ins</Text>
            <View style={styles.moodWrap}>
              {moodSummary.map(m => (
                <View key={m.key} style={[styles.moodPill, { backgroundColor: m.color + '18' }]}>
                  <Text style={styles.moodPillText}>
                    {m.emoji} {m.label}: <Text style={{ fontWeight: '900', color: m.color }}>{m.count}</Text>
                  </Text>
                </View>
              ))}
            </View>
          </View>
        )}

        {/* Consistency Heatmap */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Consistency</Text>
          <Text style={styles.sectionSub}>Last 4 weeks across all habits</Text>
          <ConsistencyChart habits={habits} logIndex={logIndex} />
        </View>

        {/* Habit Breakdown */}
        {habitBreakdown.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Habit Breakdown</Text>
            <Text style={styles.sectionSub}>30-day completion rate & streaks</Text>
            {habitBreakdown.map(({ habit, currentStreak, bestStreak, rate30, completed30 }) => (
              <View key={habit.id} style={styles.breakdownRow}>
                <View style={[styles.breakdownIconBg, { backgroundColor: habit.color + '20' }]}>
                  <Text style={styles.breakdownIcon}>{habit.icon}</Text>
                </View>
                <View style={styles.breakdownInfo}>
                  <View style={styles.breakdownTop}>
                    <Text style={styles.breakdownName} numberOfLines={1}>{habit.name}</Text>
                    <Text style={[styles.breakdownRate, { color: habit.color }]}>{rate30}%</Text>
                  </View>
                  <View style={styles.breakdownBarBg}>
                    <View
                      style={[
                        styles.breakdownBarFill,
                        { width: `${rate30}%`, backgroundColor: habit.color },
                      ]}
                    />
                  </View>
                  <Text style={styles.breakdownMeta}>
                    {completed30}/30 days · 🔥 {currentStreak}d current · 👑 {bestStreak}d best
                  </Text>
                </View>
              </View>
            ))}
          </View>
        )}

        {/* AI Reflections */}
        {habits.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>AI Reflections ✨</Text>
            <Text style={styles.sectionSub}>Personalized summaries of your progress</Text>

            {summaryError && <Text style={styles.summaryError}>{summaryError}</Text>}

            <View style={[styles.insightBox, { backgroundColor: Colors.lavenderSoft }]}>
              <View style={styles.insightHeader}>
                <Text style={styles.insightLabel}>Weekly Summary</Text>
                <TouchableOpacity
                  style={styles.insightBtn}
                  onPress={() => handleGenerateSummary('weekly_summary')}
                  disabled={aiLoading}
                >
                  {aiLoading ? (
                    <ActivityIndicator size="small" color={Colors.purple} />
                  ) : (
                    <Text style={styles.insightBtnText}>
                      {weeklyInsight ? 'Refresh ↻' : 'Generate'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
              <Text style={weeklyInsight ? styles.insightBody : styles.insightPlaceholder}>
                {weeklyInsight ? weeklyInsight.content : 'Generate a reflection on your last 7 days.'}
              </Text>
            </View>

            <View style={[styles.insightBox, { backgroundColor: Colors.skySoft, marginBottom: 0 }]}>
              <View style={styles.insightHeader}>
                <Text style={styles.insightLabel}>Monthly Summary</Text>
                <TouchableOpacity
                  style={styles.insightBtn}
                  onPress={() => handleGenerateSummary('monthly_summary')}
                  disabled={aiLoading}
                >
                  {aiLoading ? (
                    <ActivityIndicator size="small" color={Colors.sky} />
                  ) : (
                    <Text style={[styles.insightBtnText, { color: Colors.sky }]}>
                      {monthlyInsight ? 'Refresh ↻' : 'Generate'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
              <Text style={monthlyInsight ? styles.insightBody : styles.insightPlaceholder}>
                {monthlyInsight ? monthlyInsight.content : 'Generate a reflection on your last 30 days.'}
              </Text>
            </View>
          </View>
        )}

        {/* Activity Log */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Activity Log</Text>
          <Text style={styles.sectionSub}>Completed check-ins grouped by day</Text>
          {sections.length === 0 ? (
            <Text style={styles.emptyLogText}>No completed logs yet. Check off a habit to start! 🌱</Text>
          ) : (
            sections.map(section => (
              <View key={section.date} style={styles.logGroup}>
                <Text style={styles.logGroupTitle}>{section.title}</Text>
                {section.data.map(item => (
                  <View key={item.id} style={styles.logRow}>
                    <Text style={styles.logEmoji}>{item.habit?.icon ?? '✅'}</Text>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.logName}>{item.habit?.name ?? 'Deleted habit'}</Text>
                      <Text style={styles.logMeta}>
                        {item.completedCount}× completed
                        {item.fullyCompletedAt ? ` · ${formatTime(item.fullyCompletedAt)}` : ''}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            ))
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: Colors.bg,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: Colors.textPrimary,
    letterSpacing: -0.6,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    fontWeight: '600',
    marginTop: 2,
    marginBottom: Spacing.md,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: Spacing.md,
  },
  statCard: {
    width: '48%',
    flexGrow: 1,
    borderRadius: Radii.lg,
    paddingVertical: 14,
    paddingHorizontal: 12,
    alignItems: 'center',
  },
  statEmoji: {
    fontSize: 20,
    marginBottom: 4,
  },
  statNum: {
    fontSize: 24,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  cardHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
  },
  bestDayBadge: {
    backgroundColor: Colors.butterSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  bestDayText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.amber,
  },
  barChartRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-end',
    height: 110,
    marginTop: 6,
    gap: 6,
  },
  barCol: {
    flex: 1,
    alignItems: 'center',
    height: '100%',
    justifyContent: 'flex-end',
    gap: 4,
  },
  barCount: {
    fontSize: 10,
    fontWeight: '800',
    color: Colors.textSecondary,
    height: 14,
  },
  barTrack: {
    width: '100%',
    height: 70,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  barColFill: {
    width: '72%',
    borderRadius: 6,
  },
  barDay: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  moodWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  moodPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  moodPillText: {
    fontSize: 13,
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  sectionSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    marginBottom: Spacing.sm + 4,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  breakdownIconBg: {
    width: 40,
    height: 40,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breakdownIcon: {
    fontSize: 20,
  },
  breakdownInfo: {
    flex: 1,
    gap: 4,
  },
  breakdownTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  breakdownName: {
    fontSize: 14,
    fontWeight: '800',
    color: Colors.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  breakdownRate: {
    fontSize: 13,
    fontWeight: '900',
  },
  breakdownBarBg: {
    height: 8,
    borderRadius: Radii.pill,
    backgroundColor: Colors.surfaceMuted,
    overflow: 'hidden',
  },
  breakdownBarFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  breakdownMeta: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  summaryError: {
    color: Colors.rose,
    fontSize: 13,
    marginBottom: Spacing.sm,
  },
  insightBox: {
    borderRadius: Radii.md,
    padding: 12,
    marginBottom: 10,
  },
  insightHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  insightLabel: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  insightBtn: {
    backgroundColor: Colors.white,
    paddingHorizontal: 11,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    minWidth: 70,
    alignItems: 'center',
  },
  insightBtnText: {
    color: Colors.purple,
    fontSize: 12,
    fontWeight: '800',
  },
  insightBody: {
    fontSize: 13,
    color: Colors.textPrimary,
    lineHeight: 19,
  },
  insightPlaceholder: {
    fontSize: 13,
    color: Colors.textSecondary,
  },
  emptyLogText: {
    color: Colors.textMuted,
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: Spacing.md,
  },
  logGroup: {
    marginBottom: Spacing.md,
  },
  logGroupTitle: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 6,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  logEmoji: {
    fontSize: 18,
  },
  logName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  logMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
});
