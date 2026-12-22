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
import { Colors, Radii, Shadows, Spacing } from '../../src/theme';
import { todayKey } from '../../src/date';

function formatReminder(hour?: number, minute?: number): string {
  if (hour === undefined) return 'Off';
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  return `${displayHour}:${String(minute ?? 0).padStart(2, '0')} ${period}`;
}

export default function ProfileScreen() {
  const router = useRouter();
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
      setNotice('Display name updated!');
    }
    setEditing(false);
  };

  const handleUseFreeze = () => {
    const ok = useStreakFreeze(todayStr);
    if (ok) {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      setNotice('❄️ Rest day freeze activated for today!');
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
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <Text style={styles.title}>You & Settings 😊</Text>

        {/* Hero Profile Card */}
        <View style={styles.heroCard}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>
              {userName ? userName.charAt(0).toUpperCase() : '🌟'}
            </Text>
          </View>

          {editing ? (
            <View style={styles.editWrap}>
              <TextInput
                style={styles.nameInput}
                value={nameInput}
                onChangeText={setNameInput}
                placeholder="Your name"
                placeholderTextColor={Colors.textSubtle}
                autoFocus
                onSubmitEditing={handleSaveName}
              />
              <TouchableOpacity style={styles.saveNameBtn} onPress={handleSaveName}>
                <Text style={styles.saveNameText}>Save</Text>
              </TouchableOpacity>
            </View>
          ) : (
            <TouchableOpacity
              onPress={() => {
                setNameInput(userName);
                setEditing(true);
              }}
              style={styles.nameCenter}
            >
              <Text style={styles.userName}>{userName || 'Wellness Explorer'}</Text>
              <Text style={styles.editHint}>Tap to edit name ✏️</Text>
            </TouchableOpacity>
          )}

          {/* Level & XP Bar */}
          <View style={styles.levelBox}>
            <View style={styles.levelRow}>
              <Text style={styles.levelBadge}>🏅 Level {level}</Text>
              <Text style={styles.xpText}>{xp} XP total</Text>
            </View>
            <View style={styles.xpBarBg}>
              <View style={[styles.xpBarFill, { width: `${xpPct}%` }]} />
            </View>
            <Text style={styles.xpSub}>{xpInLevel} / 150 XP to Level {level + 1}</Text>
          </View>
        </View>

        {notice && (
          <View style={styles.noticePill}>
            <Text style={styles.noticeText}>{notice}</Text>
          </View>
        )}

        {/* Quick stats */}
        <View style={styles.quickRow}>
          <View style={[styles.quickCard, { backgroundColor: Colors.mintSoft }]}>
            <Text style={[styles.quickValue, { color: Colors.mint }]}>{totalDone}</Text>
            <Text style={styles.quickLabel}>Check-ins</Text>
          </View>
          <View style={[styles.quickCard, { backgroundColor: Colors.butterSoft }]}>
            <Text style={[styles.quickValue, { color: Colors.amber }]}>{challenges.length}</Text>
            <Text style={styles.quickLabel}>Quests</Text>
          </View>
          <View style={[styles.quickCard, { backgroundColor: Colors.skySoft }]}>
            <Text style={[styles.quickValue, { color: Colors.sky }]}>{streakFreezes}</Text>
            <Text style={styles.quickLabel}>Freezes</Text>
          </View>
        </View>

        {/* Streak Freeze Card */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>❄️ Streak Freeze / Rest Day</Text>
          <Text style={styles.sectionSub}>
            Need a breather today? Use a freeze token to protect your momentum.
          </Text>
          <TouchableOpacity
            style={[
              styles.freezeBtn,
              (isTodayFrozen || streakFreezes <= 0) && styles.freezeBtnDisabled,
            ]}
            onPress={handleUseFreeze}
            disabled={isTodayFrozen || streakFreezes <= 0}
          >
            <Text style={styles.freezeBtnText}>
              {isTodayFrozen
                ? '✓ Rest Day Active Today'
                : `Use 1 Freeze Token (${streakFreezes} left)`}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Reminders Overview */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>⏰ Reminders Overview</Text>
          {habits.length === 0 ? (
            <Text style={styles.emptyText}>Add a habit to configure reminders.</Text>
          ) : (
            habits.map(h => (
              <TouchableOpacity
                key={h.id}
                style={styles.reminderRow}
                onPress={() => router.push({ pathname: '/habit-modal', params: { editId: h.id } })}
              >
                <Text style={styles.reminderEmoji}>{h.icon}</Text>
                <Text style={styles.reminderName} numberOfLines={1}>{h.name}</Text>
                <View
                  style={[
                    styles.reminderBadge,
                    { backgroundColor: h.reminderHour !== undefined ? Colors.mintSoft : Colors.surfaceMuted },
                  ]}
                >
                  <Text
                    style={[
                      styles.reminderTime,
                      { color: h.reminderHour !== undefined ? Colors.mint : Colors.textSubtle },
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
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>⚙️ Data & Account</Text>
          <TouchableOpacity style={styles.actionRow} onPress={handleExport}>
            <Text style={styles.actionText}>⬇️ Export JSON Backup</Text>
          </TouchableOpacity>
          <TouchableOpacity
            style={styles.actionRow}
            onPress={() => {
              clearAIInsights();
              setNotice('Cleared cached AI insights.');
            }}
          >
            <Text style={styles.actionText}>🧹 Clear Cached AI Insights</Text>
          </TouchableOpacity>
          <TouchableOpacity style={styles.signOutBtn} onPress={handleSignOut}>
            <Text style={styles.signOutText}>Sign Out</Text>
          </TouchableOpacity>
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
  container: {
    paddingHorizontal: Spacing.md,
    paddingTop: Platform.OS === 'android' ? 16 : 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
    color: Colors.textPrimary,
    letterSpacing: -0.6,
    marginBottom: Spacing.md,
  },
  heroCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.xl,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.lg,
    alignItems: 'center',
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  avatar: {
    width: 72,
    height: 72,
    borderRadius: 36,
    backgroundColor: Colors.peachSoft,
    borderWidth: 3,
    borderColor: Colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 10,
  },
  avatarText: {
    fontSize: 30,
    fontWeight: '900',
    color: Colors.accentBright,
  },
  nameCenter: {
    alignItems: 'center',
  },
  userName: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textPrimary,
  },
  editHint: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    fontWeight: '600',
  },
  editWrap: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
    marginTop: 6,
  },
  nameInput: {
    flex: 1,
    backgroundColor: Colors.bg,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderColor: Colors.accent,
    paddingHorizontal: 14,
    paddingVertical: 10,
    fontSize: 15,
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  saveNameBtn: {
    backgroundColor: Colors.accent,
    borderRadius: Radii.md,
    paddingHorizontal: 18,
    justifyContent: 'center',
  },
  saveNameText: {
    color: Colors.white,
    fontWeight: '800',
  },
  levelBox: {
    width: '100%',
    backgroundColor: Colors.lavenderSoft,
    borderRadius: Radii.lg,
    padding: 14,
    marginTop: Spacing.md,
  },
  levelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  levelBadge: {
    fontSize: 14,
    fontWeight: '900',
    color: Colors.purple,
  },
  xpText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  xpBarBg: {
    height: 10,
    borderRadius: Radii.pill,
    backgroundColor: Colors.white,
    overflow: 'hidden',
  },
  xpBarFill: {
    height: '100%',
    borderRadius: Radii.pill,
    backgroundColor: Colors.purple,
  },
  xpSub: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '700',
    marginTop: 6,
    textAlign: 'center',
  },
  noticePill: {
    backgroundColor: Colors.mintSoft,
    borderRadius: Radii.md,
    paddingVertical: 10,
    paddingHorizontal: 14,
    marginBottom: Spacing.md,
  },
  noticeText: {
    color: Colors.mint,
    fontWeight: '800',
    fontSize: 13,
    textAlign: 'center',
  },
  quickRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: Spacing.md,
  },
  quickCard: {
    flex: 1,
    borderRadius: Radii.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  quickValue: {
    fontSize: 22,
    fontWeight: '900',
  },
  quickLabel: {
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
  sectionTitle: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: 4,
  },
  sectionSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginBottom: 12,
  },
  freezeBtn: {
    backgroundColor: Colors.sky,
    borderRadius: Radii.pill,
    paddingVertical: 13,
    alignItems: 'center',
  },
  freezeBtnDisabled: {
    backgroundColor: Colors.surfaceMuted,
  },
  freezeBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 13,
    paddingVertical: 8,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  reminderEmoji: {
    fontSize: 18,
  },
  reminderName: {
    flex: 1,
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  reminderBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  reminderTime: {
    fontSize: 12,
    fontWeight: '800',
  },
  actionRow: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.md,
    paddingVertical: 13,
    paddingHorizontal: 14,
    marginTop: 8,
  },
  actionText: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  signOutBtn: {
    backgroundColor: Colors.dangerSoft,
    borderRadius: Radii.pill,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 12,
  },
  signOutText: {
    color: Colors.rose,
    fontSize: 14,
    fontWeight: '800',
  },
});
