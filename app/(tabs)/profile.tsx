import React, { useMemo, useState } from 'react';
import {
  Alert,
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
import { supabase } from '../../src/supabase';
import { Radii, Spacing, Typography } from '../../src/theme';
import { useTheme } from '../../src/useTheme';
import OdometerText from '../../src/components/motion/OdometerText';
import { todayKey } from '../../src/date';
import {
  BellIcon,
  DownloadIcon,
  LogOutIcon,
  SnowflakeIcon,
} from '../../src/components/Icons';
import ThemeSwitcher from '../../src/components/ThemeSwitcher';

function formatReminder(hour?: number, minute?: number): string {
  if (hour === undefined) return 'Off';
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${displayHour}:${String(minute ?? 0).padStart(2, '0')} ${period}`;
}

export default function ProfileScreen() {
  const router = useRouter();
  const { colors } = useTheme();
  const userName = useStore(s => s.userName);
  const habits = useStore(s => s.habits);
  const logs = useStore(s => s.logs);
  const challenges = useStore(s => s.challenges);
  const focusSessions = useStore(s => s.focusSessions);
  const dailyReflections = useStore(s => s.dailyReflections);
  const streakFreezes = useStore(s => s.streakFreezes);
  const frozenDates = useStore(s => s.frozenDates);
  const useStreakFreeze = useStore(s => s.useStreakFreeze);
  const updateUserName = useStore(s => s.updateUserName);
  const clearAIInsights = useStore(s => s.clearAIInsights);
  const clearUserData = useStore(s => s.clearUserData);

  const [editing, setEditing] = useState(false);
  const [nameInput, setNameInput] = useState(userName);
  const [notice, setNotice] = useState<string | null>(null);

  const todayStr = todayKey();
  const isTodayFrozen = frozenDates.includes(todayStr);

  const { totalDone, xp, level, xpInLevel, xpPct } = useMemo(() => {
    const done = logs.filter(l => l.fullyCompletedAt).length;
    const focusPts = focusSessions.reduce((acc, s) => acc + s.minutes, 0);
    const totalXp = done * 25 + focusPts * 2;
    const lvl = Math.floor(totalXp / 150) + 1;
    const inLvl = totalXp % 150;
    return {
      totalDone: done,
      xp: totalXp,
      level: lvl,
      xpInLevel: inLvl,
      xpPct: Math.round((inLvl / 150) * 100),
    };
  }, [logs, focusSessions]);

  const handleSaveName = () => {
    const trimmed = nameInput.trim();
    if (trimmed) {
      updateUserName(trimmed);
      setNotice('Display name updated.');
    }
    setEditing(false);
  };

  const handleUseFreeze = () => {
    const ok = useStreakFreeze(todayStr);
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setNotice('Streak freeze activated for today.');
    } else {
      setNotice(isTodayFrozen ? 'Today already has a freeze active.' : 'No streak freezes left.');
    }
  };

  const handleExport = () => {
    const payload = JSON.stringify(
      {
        exportedAt: new Date().toISOString(),
        userName,
        habits,
        logs,
        challenges,
        dailyReflections,
        focusSessions,
        streakFreezes,
        frozenDates,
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
      setNotice('Backup downloaded as JSON.');
    } else {
      Alert.alert(
        'Backup Ready',
        `${habits.length} habits, ${logs.length} logs, and ${focusSessions.length} focus sessions ready to export.`,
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
      if (window.confirm('Are you sure you want to sign out?')) doSignOut();
    } else {
      Alert.alert('Sign Out', 'Are you sure you want to sign out?', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Sign Out', style: 'destructive', onPress: doSignOut },
      ]);
    }
  };

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={[styles.kicker, { color: colors.textMuted }]}>ACCOUNT & PREFERENCES</Text>
        <Text style={[styles.title, { color: colors.textPrimary }]}>Profile</Text>

        {/* Hero Profile Bento Card */}
        <View style={[styles.heroCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.heroTop}>
            <View
              style={[
                styles.avatar,
                { backgroundColor: colors.accentSoft, borderColor: colors.accent },
              ]}
            >
              <Text style={[styles.avatarText, { color: colors.accent }]}>
                {userName ? userName.charAt(0).toUpperCase() : 'U'}
              </Text>
            </View>

            <View style={{ flex: 1 }}>
              {editing ? (
                <View style={styles.editWrap}>
                  <TextInput
                    style={[
                      styles.nameInput,
                      {
                        backgroundColor: colors.surfaceMuted,
                        borderColor: colors.accent,
                        color: colors.textPrimary,
                      },
                    ]}
                    value={nameInput}
                    onChangeText={setNameInput}
                    placeholder="Your name"
                    placeholderTextColor={colors.textSubtle}
                    autoFocus
                    onSubmitEditing={handleSaveName}
                  />
                  <TouchableOpacity
                    style={[styles.saveNameBtn, { backgroundColor: colors.accent }]}
                    onPress={handleSaveName}
                  >
                    <Text style={[styles.saveNameText, { color: colors.textOnAccent }]}>Save</Text>
                  </TouchableOpacity>
                </View>
              ) : (
                <TouchableOpacity
                  onPress={() => {
                    setNameInput(userName);
                    setEditing(true);
                  }}
                >
                  <Text style={[styles.userName, { color: colors.textPrimary }]}>
                    {userName || 'Member'}
                  </Text>
                  <Text style={[styles.editHint, { color: colors.textMuted }]}>Tap to edit display name</Text>
                </TouchableOpacity>
              )}
            </View>
          </View>

          {/* Level & XP Bar */}
          <View style={[styles.levelBox, { backgroundColor: colors.surfaceMuted }]}>
            <View style={styles.levelRow}>
              <Text style={[styles.levelBadge, Typography.tabularNums, { color: colors.accent }]}>LEVEL {level}</Text>
              <Text style={[styles.xpText, Typography.tabularNums, { color: colors.textSecondary }]}>{xp} XP total</Text>
            </View>
            <View style={[styles.xpBarBg, { backgroundColor: colors.border }]}>
              <View style={[styles.xpBarFill, { width: `${xpPct}%`, backgroundColor: colors.accent }]} />
            </View>
            <Text style={[styles.xpSub, { color: colors.textMuted }]}>
              {xpInLevel} / 150 XP to Level {level + 1}
            </Text>
          </View>
        </View>

        {notice && (
          <View style={[styles.noticePill, { backgroundColor: colors.mintSoft, borderColor: colors.mint + '55' }]}>
            <Text style={[styles.noticeText, { color: colors.mint }]}>{notice}</Text>
          </View>
        )}

        {/* Quick Bento Metrics */}
        <View style={styles.quickRow}>
          <View style={[styles.quickCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <OdometerText value={totalDone} style={[styles.quickValue, { color: colors.accent }]} />
            <Text style={[styles.quickLabel, { color: colors.textMuted }]}>CHECK-INS</Text>
          </View>
          <View style={[styles.quickCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <OdometerText value={challenges.length} style={[styles.quickValue, { color: colors.purple }]} />
            <Text style={[styles.quickLabel, { color: colors.textMuted }]}>QUESTS</Text>
          </View>
          <View style={[styles.quickCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <OdometerText value={streakFreezes} style={[styles.quickValue, { color: colors.sky }]} />
            <Text style={[styles.quickLabel, { color: colors.textMuted }]}>FREEZES</Text>
          </View>
        </View>

        {/* Appearance (Light / Dark / Device) */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Appearance</Text>
          <Text style={[styles.sectionSub, { color: colors.textMuted }]}>
            Choose Light, Dark, or match your device appearance automatically.
          </Text>
          <ThemeSwitcher />
        </View>

        {/* Streak Freeze Card */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeaderInline}>
            <SnowflakeIcon size={16} color={colors.sky} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginBottom: 0 }]}>
              Streak Freeze
            </Text>
          </View>
          <Text style={[styles.sectionSub, { color: colors.textMuted, marginTop: 6 }]}>
            Protect your momentum on rest days without breaking your chain.
          </Text>
          <TouchableOpacity
            style={[
              styles.freezeBtn,
              {
                backgroundColor:
                  isTodayFrozen || streakFreezes <= 0 ? colors.surfaceMuted : colors.sky,
              },
            ]}
            onPress={handleUseFreeze}
            disabled={isTodayFrozen || streakFreezes <= 0}
          >
            <Text
              style={[
                styles.freezeBtnText,
                {
                  color:
                    isTodayFrozen || streakFreezes <= 0 ? colors.textSubtle : colors.textOnAccent,
                },
              ]}
            >
              {isTodayFrozen
                ? 'Rest Day Active Today'
                : `Activate Freeze (${streakFreezes} left)`}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Reminders Overview */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <View style={styles.sectionHeaderInline}>
            <BellIcon size={15} color={colors.amber} />
            <Text style={[styles.sectionTitle, { color: colors.textPrimary, marginBottom: 0 }]}>
              Reminders
            </Text>
          </View>
          {habits.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Add a habit to configure daily reminders.
            </Text>
          ) : (
            habits.map(h => (
              <TouchableOpacity
                key={h.id}
                style={[styles.reminderRow, { borderBottomColor: colors.border }]}
                onPress={() => router.push({ pathname: '/habit-modal', params: { editId: h.id } })}
              >
                <Text style={styles.reminderEmoji}>{h.icon}</Text>
                <Text style={[styles.reminderName, { color: colors.textPrimary }]} numberOfLines={1}>
                  {h.name}
                </Text>
                <View
                  style={[
                    styles.reminderBadge,
                    {
                      backgroundColor:
                        h.reminderHour !== undefined ? colors.mintSoft : colors.surfaceMuted,
                    },
                  ]}
                >
                  <Text
                    style={[
                      styles.reminderTime,
                      { color: h.reminderHour !== undefined ? colors.mint : colors.textSubtle },
                    ]}
                  >
                    {formatReminder(h.reminderHour, h.reminderMinute)}
                  </Text>
                </View>
              </TouchableOpacity>
            ))
          )}
        </View>

        {/* Data & Account */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Data & Account</Text>
          <TouchableOpacity
            style={[styles.actionRow, { backgroundColor: colors.surfaceMuted }]}
            onPress={handleExport}
          >
            <DownloadIcon size={15} color={colors.textPrimary} />
            <Text style={[styles.actionText, { color: colors.textPrimary }]}>Export JSON Backup</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.actionRow, { backgroundColor: colors.surfaceMuted }]}
            onPress={() => {
              clearAIInsights();
              setNotice('Cleared cached AI insights.');
            }}
          >
            <Text style={[styles.actionText, { color: colors.textPrimary }]}>Clear Cached AI Insights</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={[styles.signOutBtn, { backgroundColor: colors.dangerSoft }]}
            onPress={handleSignOut}
          >
            <LogOutIcon size={15} color={colors.rose} />
            <Text style={[styles.signOutText, { color: colors.rose }]}>Sign Out</Text>
          </TouchableOpacity>
        </View>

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
  heroCard: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: 12,
  },
  heroTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  avatar: {
    width: 58,
    height: 58,
    borderRadius: 29,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: {
    fontSize: 24,
    fontWeight: '900',
  },
  userName: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  editHint: {
    fontSize: 12,
    marginTop: 2,
    fontWeight: '600',
  },
  editWrap: {
    flexDirection: 'row',
    gap: 8,
  },
  nameInput: {
    flex: 1,
    borderRadius: Radii.sm,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 14,
    fontWeight: '700',
  },
  saveNameBtn: {
    borderRadius: Radii.sm,
    paddingHorizontal: 14,
    justifyContent: 'center',
  },
  saveNameText: {
    fontWeight: '800',
    fontSize: 13,
  },
  levelBox: {
    borderRadius: Radii.md,
    padding: 12,
    marginTop: 14,
  },
  levelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  levelBadge: {
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  xpText: {
    fontSize: 12,
    fontWeight: '700',
  },
  xpBarBg: {
    height: 7,
    borderRadius: Radii.pill,
    overflow: 'hidden',
  },
  xpBarFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  xpSub: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 6,
  },
  noticePill: {
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: 12,
  },
  noticeText: {
    fontWeight: '800',
    fontSize: 12.5,
    textAlign: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  quickCard: {
    flex: 1,
    borderRadius: Radii.lg,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: 'center',
  },
  quickValue: {
    fontSize: 20,
    fontWeight: '900',
  },
  quickLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 2,
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: 12,
  },
  sectionHeaderInline: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 4,
  },
  sectionSub: {
    fontSize: 12.5,
    marginBottom: 12,
    lineHeight: 18,
  },
  themeToggleRow: {
    flexDirection: 'row',
    borderRadius: Radii.pill,
    padding: 4,
    gap: 4,
  },
  themeBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 10,
    borderRadius: Radii.pill,
  },
  themeBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  freezeBtn: {
    borderRadius: Radii.pill,
    paddingVertical: 12,
    alignItems: 'center',
  },
  freezeBtnText: {
    fontSize: 13.5,
    fontWeight: '900',
  },
  emptyText: {
    fontSize: 13,
    paddingTop: 10,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  reminderEmoji: {
    fontSize: 17,
  },
  reminderName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
  },
  reminderBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  reminderTime: {
    fontSize: 11.5,
    fontWeight: '800',
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    borderRadius: Radii.md,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginTop: 8,
  },
  actionText: {
    fontSize: 14,
    fontWeight: '700',
  },
  signOutBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    borderRadius: Radii.pill,
    paddingVertical: 13,
    marginTop: 12,
  },
  signOutText: {
    fontSize: 14,
    fontWeight: '800',
  },
});
