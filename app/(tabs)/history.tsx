import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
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
import { useStore } from '../../src/store';
import { supabase } from '../../src/supabase';
import { Colors, Radii, Spacing } from '../../src/theme';
import ConsistencyChart from '../../src/components/ConsistencyChart';
import { dateKey, parseDateKey, todayKey } from '../../src/date';
import {
  buildLogIndex,
  computeAverageCompletion,
  computeBestStreakFromSet,
  computeStreakFromSet,
  countCompletedDaysInWindow,
} from '../../src/stats';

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
  const router = useRouter();

  const habits = useStore(s => s.habits);
  const logs = useStore(s => s.logs);
  const challenges = useStore(s => s.challenges);
  const userName = useStore(s => s.userName);
  const clearUserData = useStore(s => s.clearUserData);
  const updateUserName = useStore(s => s.updateUserName);
  const fetchAIInsight = useStore(s => s.fetchAIInsight);
  const clearAIInsights = useStore(s => s.clearAIInsights);
  const aiInsights = useStore(s => s.aiInsights);
  const aiLoading = useStore(s => s.aiLoading);

  const [showAccountModal, setShowAccountModal] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState('');
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [exportNotice, setExportNotice] = useState<string | null>(null);

  const weeklyInsight = useMemo(
    () => aiInsights.find(i => i.type === 'weekly_summary'),
    [aiInsights],
  );
  const monthlyInsight = useMemo(
    () => aiInsights.find(i => i.type === 'monthly_summary'),
    [aiInsights],
  );

  // Single O(L) pass powering stats, breakdown, and heatmap
  const logIndex = useMemo(() => buildLogIndex(logs), [logs]);
  const todayStr = todayKey();

  const {
    globalCurrentStreak,
    globalBestStreak,
    sevenDayAverage,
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

    const completedLogs = logs
      .filter(l => l.fullyCompletedAt)
      .sort((a, b) => (b.fullyCompletedAt! > a.fullyCompletedAt! ? 1 : -1));

    const grouped = new Map<string, (typeof completedLogs[number] & { habit: typeof habits[number] | undefined })[]>();
    for (let i = 0; i < completedLogs.length; i++) {
      const l = completedLogs[i];
      let bucket = grouped.get(l.date);
      if (!bucket) {
        bucket = [];
        grouped.set(l.date, bucket);
      }
      bucket.push({ ...l, habit: habitMap.get(l.habitId) });
    }

    const sectionList = Array.from(grouped.entries()).map(([date, data]) => ({
      date,
      title: formatDateHeading(date, data[0]?.fullyCompletedAt),
      data,
    }));

    return {
      globalCurrentStreak: bestCurrent,
      globalBestStreak: bestOverall,
      sevenDayAverage: computeAverageCompletion(habits, logIndex, 7, todayStr),
      habitBreakdown: breakdown,
      sections: sectionList,
    };
  }, [habits, logs, logIndex, todayStr]);

  const handleGenerateSummary = async (type: 'weekly_summary' | 'monthly_summary') => {
    setSummaryError(null);
    try {
      await fetchAIInsight(type);
    } catch (e) {
      const message = e instanceof Error && e.message ? e.message : '';
      setSummaryError(message || 'Could not reach AI service. Try again later.');
    }
  };

  const handleEditName = () => {
    setNameInput(userName);
    setEditingName(true);
  };

  const handleSaveName = () => {
    const trimmed = nameInput.trim();
    if (!trimmed || trimmed === userName) {
      setEditingName(false);
      return;
    }
    const apply = () => {
      updateUserName(trimmed);
      setEditingName(false);
    };
    if (Platform.OS === 'web') {
      apply();
      return;
    }
    Alert.alert(
      'Change Name',
      `Are you sure you want to change your name to "${trimmed}"?`,
      [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Yes, Change', onPress: apply },
      ],
    );
  };

  const handleExportBackup = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        userName,
        habits,
        logs,
        challenges,
      },
      null,
      2,
    );

    if (Platform.OS === 'web' && typeof document !== 'undefined') {
      const blob = new Blob([payload], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `habit-tracker-backup-${todayStr}.json`;
      a.click();
      URL.revokeObjectURL(url);
      setExportNotice('Backup downloaded as JSON.');
    } else {
      Alert.alert(
        'Backup Ready',
        `${habits.length} habits, ${logs.length} logs, and ${challenges.length} challenges ready for export.`,
      );
    }
  };

  const handleSignOut = () => {
    const doSignOut = async () => {
      await supabase.auth.signOut();
      clearUserData();
      router.replace('/auth');
    };

    if (Platform.OS === 'web') {
      if (window.confirm('Are you sure you want to sign out?')) {
        doSignOut();
      }
    } else {
      Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: doSignOut },
      ]);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.header}>
        <Text style={styles.title}>History</Text>
        <TouchableOpacity
          style={styles.accountBtn}
          onPress={() => {
            setExportNotice(null);
            setShowAccountModal(true);
          }}
        >
          <Text style={styles.accountBtnText}>
            {userName ? userName.charAt(0).toUpperCase() : '?'}
          </Text>
        </TouchableOpacity>
      </View>

      <Modal
        visible={showAccountModal}
        transparent
        animationType="fade"
        onRequestClose={() => { setShowAccountModal(false); setEditingName(false); }}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => { setShowAccountModal(false); setEditingName(false); }}
        >
          <View style={styles.accountSheet}>
            {editingName ? (
              <View style={styles.nameEditRow}>
                <TextInput
                  style={styles.nameInput}
                  value={nameInput}
                  onChangeText={setNameInput}
                  autoFocus
                  placeholder="Your name"
                  placeholderTextColor={Colors.textMuted}
                  returnKeyType="done"
                  onSubmitEditing={handleSaveName}
                  onTouchStart={e => e.stopPropagation()}
                />
                <View style={styles.nameEditActions}>
                  <TouchableOpacity
                    style={styles.nameCancelBtn}
                    onPress={() => setEditingName(false)}
                  >
                    <Text style={styles.nameCancelText}>Cancel</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.nameSaveBtn}
                    onPress={handleSaveName}
                  >
                    <Text style={styles.nameSaveText}>Save</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : (
              <TouchableOpacity style={styles.nameRow} onPress={handleEditName} activeOpacity={0.7}>
                <View>
                  <Text style={styles.accountName}>{userName || 'Account'}</Text>
                  <Text style={styles.editNameHint}>Tap to edit name</Text>
                </View>
                <Text style={styles.editIcon}>✏️</Text>
              </TouchableOpacity>
            )}

            <View style={styles.sheetDivider} />

            <TouchableOpacity style={styles.sheetActionBtn} onPress={handleExportBackup}>
              <Text style={styles.sheetActionText}>⬇️ Export JSON Backup</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={styles.sheetActionBtn}
              onPress={() => {
                clearAIInsights();
                setExportNotice('Cleared cached AI insights.');
              }}
            >
              <Text style={styles.sheetActionText}>🧹 Clear Cached AI Insights</Text>
            </TouchableOpacity>

            {exportNotice && <Text style={styles.exportNotice}>{exportNotice}</Text>}

            <TouchableOpacity
              style={styles.signOutBtn}
              onPress={() => { setShowAccountModal(false); setEditingName(false); handleSignOut(); }}
            >
              <Text style={styles.signOutText}>Sign Out</Text>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <ScrollView contentContainerStyle={styles.scrollContent} showsVerticalScrollIndicator={false}>
        {/* Overall Stats Cards */}
        {habits.length > 0 && (
          <View style={styles.statsSummaryRow}>
            <View style={styles.statsSummaryCard}>
              <Text style={styles.statsSummaryEmoji}>🔥</Text>
              <Text style={styles.statsSummaryNumber}>{globalCurrentStreak}</Text>
              <Text style={styles.statsSummaryLabel}>Streak</Text>
            </View>
            <View style={styles.statsSummaryCard}>
              <Text style={styles.statsSummaryEmoji}>👑</Text>
              <Text style={styles.statsSummaryNumber}>{globalBestStreak}</Text>
              <Text style={styles.statsSummaryLabel}>Best Streak</Text>
            </View>
            <View style={styles.statsSummaryCard}>
              <Text style={styles.statsSummaryEmoji}>📈</Text>
              <Text style={styles.statsSummaryNumber}>{sevenDayAverage}%</Text>
              <Text style={styles.statsSummaryLabel}>7-Day Avg</Text>
            </View>
          </View>
        )}

        {/* Consistency Heatmap */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Consistency</Text>
          <Text style={styles.sectionSub}>Last 4 weeks across all habits</Text>
          <ConsistencyChart habits={habits} logIndex={logIndex} />
        </View>

        {/* Habit Breakdown / Leaderboard */}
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

        {/* AI Reflection Summaries */}
        {habits.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>AI Reflections</Text>
            <Text style={styles.sectionSub}>AI-generated summaries of your progress</Text>

            {summaryError && <Text style={styles.summaryError}>{summaryError}</Text>}

            <View style={styles.insightBox}>
              <View style={styles.insightHeader}>
                <Text style={styles.insightLabel}>Weekly Summary</Text>
                <TouchableOpacity
                  style={styles.insightBtn}
                  onPress={() => handleGenerateSummary('weekly_summary')}
                  disabled={aiLoading}
                >
                  {aiLoading ? (
                    <ActivityIndicator size="small" color={Colors.accentBright} />
                  ) : (
                    <Text style={styles.insightBtnText}>
                      {weeklyInsight ? 'Refresh ↻' : 'Generate'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
              {weeklyInsight ? (
                <>
                  <Text style={styles.insightBody}>{weeklyInsight.content}</Text>
                  <Text style={styles.insightTimestamp}>
                    Generated {new Date(weeklyInsight.generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                  </Text>
                </>
              ) : (
                <Text style={styles.insightPlaceholder}>
                  Generate a reflection on your last 7 days.
                </Text>
              )}
            </View>

            <View style={[styles.insightBox, { marginBottom: 0 }]}>
              <View style={styles.insightHeader}>
                <Text style={styles.insightLabel}>Monthly Summary</Text>
                <TouchableOpacity
                  style={styles.insightBtn}
                  onPress={() => handleGenerateSummary('monthly_summary')}
                  disabled={aiLoading}
                >
                  {aiLoading ? (
                    <ActivityIndicator size="small" color={Colors.accentBright} />
                  ) : (
                    <Text style={styles.insightBtnText}>
                      {monthlyInsight ? 'Refresh ↻' : 'Generate'}
                    </Text>
                  )}
                </TouchableOpacity>
              </View>
              {monthlyInsight ? (
                <>
                  <Text style={styles.insightBody}>{monthlyInsight.content}</Text>
                  <Text style={styles.insightTimestamp}>
                    Generated {new Date(monthlyInsight.generatedAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
                  </Text>
                </>
              ) : (
                <Text style={styles.insightPlaceholder}>
                  Generate a reflection on your last 30 days.
                </Text>
              )}
            </View>
          </View>
        )}

        {/* Recent Log History */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Activity Log</Text>
          <Text style={styles.sectionSub}>Completed check-ins grouped by day</Text>
          {sections.length === 0 ? (
            <Text style={styles.emptyLogText}>No completed logs yet. Check off a habit to start!</Text>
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
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: Spacing.md,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    paddingBottom: Spacing.sm,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  accountBtn: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: Colors.accentSoft,
    borderWidth: 1,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  accountBtnText: {
    color: Colors.accentBright,
    fontWeight: '800',
    fontSize: 16,
  },
  scrollContent: {
    paddingHorizontal: Spacing.md,
    paddingTop: Spacing.sm,
  },
  statsSummaryRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: Spacing.md,
  },
  statsSummaryCard: {
    flex: 1,
    backgroundColor: Colors.card,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statsSummaryEmoji: {
    fontSize: 18,
    marginBottom: 4,
  },
  statsSummaryNumber: {
    fontSize: 22,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  statsSummaryLabel: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textSubtle,
    marginTop: 2,
  },
  card: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  sectionSub: {
    fontSize: 12,
    color: Colors.textSubtle,
    marginTop: 2,
    marginBottom: Spacing.md,
  },
  breakdownRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 12,
  },
  breakdownIconBg: {
    width: 38,
    height: 38,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  breakdownIcon: {
    fontSize: 18,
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
    fontWeight: '700',
    color: Colors.textPrimary,
    flex: 1,
    marginRight: 8,
  },
  breakdownRate: {
    fontSize: 13,
    fontWeight: '800',
  },
  breakdownBarBg: {
    height: 6,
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
  },
  summaryError: {
    color: Colors.rose,
    fontSize: 13,
    marginBottom: Spacing.sm,
  },
  insightBox: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: 12,
    marginBottom: 10,
  },
  insightHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  insightLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  insightBtn: {
    backgroundColor: Colors.accentSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    minWidth: 70,
    alignItems: 'center',
  },
  insightBtnText: {
    color: Colors.accentBright,
    fontSize: 12,
    fontWeight: '700',
  },
  insightBody: {
    fontSize: 13,
    color: Colors.textSecondary,
    lineHeight: 19,
  },
  insightTimestamp: {
    fontSize: 11,
    color: Colors.textSubtle,
    marginTop: 6,
  },
  insightPlaceholder: {
    fontSize: 13,
    color: Colors.textSubtle,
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
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: 8,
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
    fontWeight: '600',
    color: Colors.textPrimary,
  },
  logMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: Colors.overlay,
    justifyContent: 'center',
    paddingHorizontal: Spacing.lg,
  },
  accountSheet: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    padding: Spacing.lg,
    gap: 12,
  },
  nameRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  accountName: {
    fontSize: 18,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  editNameHint: {
    fontSize: 12,
    color: Colors.textSubtle,
    marginTop: 2,
  },
  editIcon: {
    fontSize: 18,
  },
  nameEditRow: {
    gap: 10,
  },
  nameInput: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    color: Colors.textPrimary,
    fontSize: 16,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
  },
  nameEditActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    gap: 8,
  },
  nameCancelBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    backgroundColor: Colors.surfaceMuted,
  },
  nameCancelText: {
    color: Colors.textMuted,
    fontWeight: '600',
  },
  nameSaveBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    backgroundColor: Colors.accent,
  },
  nameSaveText: {
    color: Colors.white,
    fontWeight: '700',
  },
  sheetDivider: {
    height: 1,
    backgroundColor: Colors.border,
  },
  sheetActionBtn: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  sheetActionText: {
    color: Colors.textSecondary,
    fontSize: 14,
    fontWeight: '600',
  },
  exportNotice: {
    color: Colors.accentBright,
    fontSize: 12,
    textAlign: 'center',
  },
  signOutBtn: {
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.rose,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  signOutText: {
    color: Colors.rose,
    fontSize: 14,
    fontWeight: '700',
  },
});
