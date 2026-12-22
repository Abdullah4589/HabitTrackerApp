import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useStore } from '../../src/store';
import { Colors, Radii, Shadows, Spacing } from '../../src/theme';
import ProgressRing from '../../src/components/ProgressRing';
import CelebrationOverlay from '../../src/components/CelebrationOverlay';
import { playChime } from '../../src/sound';
import { todayKey } from '../../src/date';

const PRESETS = [
  { label: 'Quick', minutes: 5, emoji: '⚡', color: '#F59E0B' },
  { label: 'Sprint', minutes: 15, emoji: '🚀', color: '#0EA5E9' },
  { label: 'Pomodoro', minutes: 25, emoji: '🍅', color: '#FF6B6B' },
  { label: 'Deep', minutes: 45, emoji: '🧠', color: '#8B5CF6' },
];

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function FocusScreen() {
  const { habitId: paramHabitId } = useLocalSearchParams<{ habitId?: string }>();
  const habits = useStore(s => s.habits);
  const focusSessions = useStore(s => s.focusSessions);
  const logFocusSession = useStore(s => s.logFocusSession);

  const [presetIndex, setPresetIndex] = useState(2); // 25m default
  const [selectedHabitId, setSelectedHabitId] = useState<string | undefined>(paramHabitId);
  const [remainingSec, setRemainingSec] = useState(PRESETS[2].minutes * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [showDone, setShowDone] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (paramHabitId) setSelectedHabitId(paramHabitId);
  }, [paramHabitId]);

  const preset = PRESETS[presetIndex];
  const totalSec = preset.minutes * 60;
  const elapsedRatio = totalSec > 0 ? (totalSec - remainingSec) / totalSec : 0;

  useEffect(() => {
    if (!isRunning) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(() => {
      setRemainingSec(prev => {
        if (prev <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          setIsRunning(false);
          logFocusSession(preset.minutes, selectedHabitId);
          playChime();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
          setShowDone(true);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning, preset.minutes, selectedHabitId, logFocusSession]);

  const handleSelectPreset = (idx: number) => {
    setIsRunning(false);
    setPresetIndex(idx);
    setRemainingSec(PRESETS[idx].minutes * 60);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleToggle = () => {
    if (remainingSec === 0) {
      setRemainingSec(totalSec);
    }
    setIsRunning(r => !r);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
  };

  const handleReset = () => {
    setIsRunning(false);
    setRemainingSec(totalSec);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleFinishEarly = () => {
    const completedMins = Math.max(1, Math.round((totalSec - remainingSec) / 60));
    setIsRunning(false);
    logFocusSession(completedMins, selectedHabitId);
    playChime();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    setShowDone(true);
    setRemainingSec(totalSec);
  };

  const todayStr = todayKey();
  const { todayMinutes, totalMinutes, todayCount } = useMemo(() => {
    let tMin = 0;
    let allMin = 0;
    let tCnt = 0;
    for (const s of focusSessions) {
      allMin += s.minutes;
      if (s.date === todayStr) {
        tMin += s.minutes;
        tCnt++;
      }
    }
    return { todayMinutes: tMin, totalMinutes: allMin, todayCount: tCnt };
  }, [focusSessions, todayStr]);

  const habitMap = useMemo(() => new Map(habits.map(h => [h.id, h])), [habits]);
  const linkedHabit = selectedHabitId ? habitMap.get(selectedHabitId) : undefined;

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Focus Timer ⏱</Text>
          <Text style={styles.subtitle}>Stay present, earn bonus focus minutes.</Text>
        </View>

        {/* Stats pills */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: Colors.lavenderSoft }]}>
            <Text style={[styles.statValue, { color: Colors.purple }]}>{todayMinutes}m</Text>
            <Text style={styles.statLabel}>Today</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: Colors.peachSoft }]}>
            <Text style={[styles.statValue, { color: Colors.accentBright }]}>{todayCount}</Text>
            <Text style={styles.statLabel}>Sessions</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: Colors.skySoft }]}>
            <Text style={[styles.statValue, { color: Colors.sky }]}>{totalMinutes}m</Text>
            <Text style={styles.statLabel}>All Time</Text>
          </View>
        </View>

        {/* Main Timer Card */}
        <View style={styles.timerCard}>
          <View style={styles.presetRow}>
            {PRESETS.map((p, idx) => {
              const active = idx === presetIndex;
              return (
                <TouchableOpacity
                  key={p.label}
                  style={[
                    styles.presetChip,
                    active && { backgroundColor: p.color, borderColor: p.color },
                  ]}
                  onPress={() => handleSelectPreset(idx)}
                  activeOpacity={0.8}
                >
                  <Text style={[styles.presetText, active && styles.presetTextActive]}>
                    {p.emoji} {p.minutes}m
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <View style={styles.ringWrap}>
            <ProgressRing
              progress={elapsedRatio}
              size={220}
              strokeWidth={14}
              color={preset.color}
              trackColor={preset.color + '20'}
              label={formatClock(remainingSec)}
              labelSize={44}
            />
            <Text style={styles.ringSub}>
              {isRunning
                ? linkedHabit
                  ? `Focusing on ${linkedHabit.icon} ${linkedHabit.name}`
                  : `${preset.label} session in progress...`
                : `${preset.emoji} ${preset.label} · ${preset.minutes} min`}
            </Text>
          </View>

          <View style={styles.controlsRow}>
            <TouchableOpacity style={styles.secondaryBtn} onPress={handleReset} activeOpacity={0.8}>
              <Text style={styles.secondaryBtnText}>↺ Reset</Text>
            </TouchableOpacity>

            <TouchableOpacity
              style={[styles.primaryBtn, { backgroundColor: preset.color }]}
              onPress={handleToggle}
              activeOpacity={0.85}
            >
              <Text style={styles.primaryBtnText}>
                {isRunning ? '⏸ Pause' : remainingSec === 0 ? '↺ Restart' : '▶ Start'}
              </Text>
            </TouchableOpacity>
          </View>

          {remainingSec < totalSec && remainingSec > 0 && (
            <TouchableOpacity style={styles.completeEarlyBtn} onPress={handleFinishEarly}>
              <Text style={[styles.completeEarlyText, { color: preset.color }]}>
                ✓ Log completed time early
              </Text>
            </TouchableOpacity>
          )}
        </View>

        {/* Link to Habit */}
        {habits.length > 0 && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Link to a Habit</Text>
            <Text style={styles.sectionSub}>Optional — tag your session to track what you practiced.</Text>
            <View style={styles.chipWrap}>
              <TouchableOpacity
                style={[styles.habitChip, !selectedHabitId && styles.habitChipActive]}
                onPress={() => setSelectedHabitId(undefined)}
              >
                <Text style={[styles.habitChipText, !selectedHabitId && styles.habitChipTextActive]}>
                  ✨ General
                </Text>
              </TouchableOpacity>
              {habits.map(h => {
                const active = selectedHabitId === h.id;
                return (
                  <TouchableOpacity
                    key={h.id}
                    style={[
                      styles.habitChip,
                      active && { backgroundColor: h.color, borderColor: h.color },
                    ]}
                    onPress={() => setSelectedHabitId(h.id)}
                  >
                    <Text style={[styles.habitChipText, active && styles.habitChipTextActive]}>
                      {h.icon} {h.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Recent sessions */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Recent Focus Sessions</Text>
          {focusSessions.length === 0 ? (
            <Text style={styles.emptyText}>Start your first focus session above! 🌱</Text>
          ) : (
            focusSessions.slice(0, 6).map(s => {
              const h = s.habitId ? habitMap.get(s.habitId) : undefined;
              return (
                <View key={s.id} style={styles.sessionRow}>
                  <Text style={styles.sessionEmoji}>{h?.icon ?? '⏱'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={styles.sessionName}>{h?.name ?? 'General Focus'}</Text>
                    <Text style={styles.sessionMeta}>
                      {s.date} · {new Date(s.completedAt).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })}
                    </Text>
                  </View>
                  <View style={styles.minBadge}>
                    <Text style={styles.minBadgeText}>{s.minutes}m</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

        <View style={{ height: 40 }} />
      </ScrollView>

      <CelebrationOverlay
        visible={showDone}
        title="Focus Complete!"
        subtitle={`Awesome job completing your focus session! Take a quick stretch & sip some water.`}
        buttonLabel="Nice!"
        onDismiss={() => setShowDone(false)}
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
    marginBottom: Spacing.md,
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
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: Spacing.md,
  },
  statCard: {
    flex: 1,
    borderRadius: Radii.md,
    paddingVertical: 14,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 22,
    fontWeight: '900',
  },
  statLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
    marginTop: 2,
  },
  timerCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.xl,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.md,
    alignItems: 'center',
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: Spacing.lg,
  },
  presetChip: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 11,
    paddingVertical: 7,
  },
  presetText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  presetTextActive: {
    color: Colors.white,
  },
  ringWrap: {
    alignItems: 'center',
    marginBottom: Spacing.lg,
    gap: 12,
  },
  ringSub: {
    fontSize: 13,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 12,
    width: '100%',
  },
  secondaryBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.pill,
    paddingVertical: 15,
    alignItems: 'center',
  },
  secondaryBtnText: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  primaryBtn: {
    flex: 2,
    borderRadius: Radii.pill,
    paddingVertical: 15,
    alignItems: 'center',
    ...Shadows.soft,
  },
  primaryBtnText: {
    fontSize: 16,
    fontWeight: '900',
    color: Colors.white,
  },
  completeEarlyBtn: {
    marginTop: 12,
    paddingVertical: 6,
  },
  completeEarlyText: {
    fontSize: 13,
    fontWeight: '800',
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
  },
  sectionSub: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
    marginBottom: Spacing.sm,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  habitChip: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  habitChipActive: {
    backgroundColor: Colors.textPrimary,
    borderColor: Colors.textPrimary,
  },
  habitChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  habitChipTextActive: {
    color: Colors.white,
  },
  emptyText: {
    fontSize: 13,
    color: Colors.textMuted,
    textAlign: 'center',
    paddingVertical: Spacing.md,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: Colors.border,
  },
  sessionEmoji: {
    fontSize: 20,
  },
  sessionName: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  sessionMeta: {
    fontSize: 11,
    color: Colors.textMuted,
    marginTop: 1,
  },
  minBadge: {
    backgroundColor: Colors.lavenderSoft,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  minBadgeText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.purple,
  },
});
