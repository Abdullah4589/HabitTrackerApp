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
import { Radii, Spacing, Typography } from '../../src/theme';
import { useTheme } from '../../src/useTheme';
import OdometerText from '../../src/components/motion/OdometerText';
import SpringPressable from '../../src/components/motion/SpringPressable';
import ProgressRing from '../../src/components/ProgressRing';
import CelebrationOverlay from '../../src/components/CelebrationOverlay';
import { PauseIcon, PlayIcon, ResetIcon } from '../../src/components/Icons';
import { playChime } from '../../src/sound';
import { todayKey } from '../../src/date';

type TimerMode = 'single' | 'pomodoro';
type PomodoroPhase = 'work' | 'short_break' | 'long_break';

const PRESETS = [
  { label: '5m', minutes: 5 },
  { label: '15m', minutes: 15 },
  { label: '25m', minutes: 25 },
  { label: '45m', minutes: 45 },
];

const BREAK_OPTIONS = [5, 10, 15];

function formatClock(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function FocusScreen() {
  const { colors } = useTheme();
  const { habitId: paramHabitId } = useLocalSearchParams<{ habitId?: string }>();
  const habits = useStore(s => s.habits);
  const focusSessions = useStore(s => s.focusSessions);
  const logFocusSession = useStore(s => s.logFocusSession);

  const [mode, setMode] = useState<TimerMode>('pomodoro');
  const [phase, setPhase] = useState<PomodoroPhase>('work');
  const [completedCycles, setCompletedCycles] = useState(0);
  const [workMinutes, setWorkMinutes] = useState(25);
  const [breakMinutes, setBreakMinutes] = useState(5);
  const [showCustomPicker, setShowCustomPicker] = useState(false);

  const [selectedHabitId, setSelectedHabitId] = useState<string | undefined>(paramHabitId);
  const [remainingSec, setRemainingSec] = useState(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [doneBanner, setDoneBanner] = useState<{ title: string; subtitle: string } | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    if (paramHabitId) setSelectedHabitId(paramHabitId);
  }, [paramHabitId]);

  const activeDurationMinutes =
    mode === 'single' || phase === 'work'
      ? workMinutes
      : phase === 'long_break'
        ? breakMinutes * 2
        : breakMinutes;

  const totalSec = activeDurationMinutes * 60;
  const elapsedRatio = totalSec > 0 ? (totalSec - remainingSec) / totalSec : 0;

  const ringColor =
    phase === 'work' || mode === 'single'
      ? colors.accent
      : phase === 'long_break'
        ? colors.purple
        : colors.sky;

  useEffect(() => {
    if (!isRunning) {
      if (intervalRef.current) clearInterval(intervalRef.current);
      return;
    }

    intervalRef.current = setInterval(() => {
      setRemainingSec(prev => {
        if (prev <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          playChime();
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);

          if (mode === 'single') {
            setIsRunning(false);
            logFocusSession(workMinutes, selectedHabitId);
            setDoneBanner({
              title: 'Focus Complete',
              subtitle: `Logged ${workMinutes} minutes of focused work.`,
            });
            return 0;
          }

          // Pomodoro auto-cycle transition
          if (phase === 'work') {
            logFocusSession(workMinutes, selectedHabitId);
            const nextCycles = completedCycles + 1;
            setCompletedCycles(nextCycles);
            const isLong = nextCycles % 4 === 0;
            const nextPhase: PomodoroPhase = isLong ? 'long_break' : 'short_break';
            const nextMins = isLong ? breakMinutes * 2 : breakMinutes;
            setPhase(nextPhase);
            return nextMins * 60;
          } else {
            // Break finished -> back to work
            setPhase('work');
            return workMinutes * 60;
          }
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) clearInterval(intervalRef.current);
    };
  }, [isRunning, mode, phase, workMinutes, breakMinutes, completedCycles, selectedHabitId, logFocusSession]);

  const applyWorkDuration = (mins: number) => {
    const clamped = Math.max(1, Math.min(120, mins));
    setIsRunning(false);
    setWorkMinutes(clamped);
    if (phase === 'work' || mode === 'single') {
      setRemainingSec(clamped * 60);
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const applyBreakDuration = (mins: number) => {
    setIsRunning(false);
    setBreakMinutes(mins);
    if (mode === 'pomodoro' && phase !== 'work') {
      setRemainingSec((phase === 'long_break' ? mins * 2 : mins) * 60);
    }
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const switchMode = (next: TimerMode) => {
    setIsRunning(false);
    setMode(next);
    setPhase('work');
    setRemainingSec(workMinutes * 60);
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
    setPhase('work');
    setRemainingSec(workMinutes * 60);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleSkipPhase = () => {
    setIsRunning(false);
    if (phase === 'work') {
      const nextIsLong = (completedCycles + 1) % 4 === 0;
      setPhase(nextIsLong ? 'long_break' : 'short_break');
      setRemainingSec((nextIsLong ? breakMinutes * 2 : breakMinutes) * 60);
    } else {
      setPhase('work');
      setRemainingSec(workMinutes * 60);
    }
  };

  const handleFinishEarly = () => {
    const completedMins = Math.max(1, Math.round((totalSec - remainingSec) / 60));
    setIsRunning(false);
    if (phase === 'work' || mode === 'single') {
      logFocusSession(completedMins, selectedHabitId);
      setDoneBanner({
        title: 'Session Logged',
        subtitle: `Saved ${completedMins} focus minutes to your daily total.`,
      });
    }
    setPhase('work');
    setRemainingSec(workMinutes * 60);
    playChime();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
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

  const phaseLabel =
    mode === 'single'
      ? 'DEEP FOCUS'
      : phase === 'work'
        ? `WORK · ROUND ${(completedCycles % 4) + 1}/4`
        : phase === 'long_break'
          ? 'LONG BREAK'
          : 'SHORT BREAK';

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={[styles.kicker, { color: colors.textMuted }]}>DEEP WORK ENGINE</Text>
          <Text style={[styles.title, { color: colors.textPrimary }]}>Focus Timer</Text>
        </View>

        {/* Bento Metrics Strip */}
        <View style={styles.statsRow}>
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <OdometerText value={todayMinutes} suffix="m" style={[styles.statValue, { color: colors.accent }]} />
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>TODAY</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <OdometerText value={todayCount} style={[styles.statValue, { color: colors.purple }]} />
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>SESSIONS</Text>
          </View>
          <View style={[styles.statCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <OdometerText value={totalMinutes} suffix="m" style={[styles.statValue, { color: colors.sky }]} />
            <Text style={[styles.statLabel, { color: colors.textMuted }]}>ALL TIME</Text>
          </View>
        </View>

        {/* Mode Segmented Toggle */}
        <View style={[styles.modeBar, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {([
            { key: 'pomodoro', label: 'Pomodoro Cycle' },
            { key: 'single', label: 'Single Timer' },
          ] as const).map(item => {
            const active = mode === item.key;
            return (
              <TouchableOpacity
                key={item.key}
                style={[
                  styles.modeBtn,
                  active && { backgroundColor: colors.accent },
                ]}
                onPress={() => switchMode(item.key)}
                activeOpacity={0.8}
              >
                <Text
                  style={[
                    styles.modeBtnText,
                    { color: active ? colors.textOnAccent : colors.textMuted },
                  ]}
                >
                  {item.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Main Bento Timer Card */}
        <View style={[styles.timerCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
          {/* Phase Badge + Pomodoro Cycle Dots */}
          <View style={styles.phaseRow}>
            <View style={[styles.phasePill, { backgroundColor: ringColor + '20', borderColor: ringColor + '55' }]}>
              <Text style={[styles.phasePillText, { color: ringColor }]}>{phaseLabel}</Text>
            </View>
            {mode === 'pomodoro' && (
              <View style={styles.cycleDots}>
                {[0, 1, 2, 3].map(i => {
                  const filled = i < (completedCycles % 4);
                  return (
                    <View
                      key={i}
                      style={[
                        styles.cycleDot,
                        {
                          backgroundColor: filled ? colors.accent : colors.surfaceMuted,
                          borderColor: filled ? colors.accent : colors.borderStrong,
                        },
                      ]}
                    />
                  );
                })}
              </View>
            )}
          </View>

          {/* Duration Presets + Custom Toggle */}
          <View style={styles.presetRow}>
            {PRESETS.map(p => {
              const active = !showCustomPicker && workMinutes === p.minutes;
              return (
                <TouchableOpacity
                  key={p.label}
                  style={[
                    styles.presetChip,
                    {
                      backgroundColor: active ? colors.accent : colors.surfaceMuted,
                      borderColor: active ? colors.accent : colors.border,
                    },
                  ]}
                  onPress={() => {
                    setShowCustomPicker(false);
                    applyWorkDuration(p.minutes);
                  }}
                >
                  <Text
                    style={[
                      styles.presetText,
                      { color: active ? colors.textOnAccent : colors.textSecondary },
                    ]}
                  >
                    {p.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
            <TouchableOpacity
              style={[
                styles.presetChip,
                {
                  backgroundColor: showCustomPicker ? colors.purple : colors.surfaceMuted,
                  borderColor: showCustomPicker ? colors.purple : colors.border,
                },
              ]}
              onPress={() => setShowCustomPicker(v => !v)}
            >
              <Text
                style={[
                  styles.presetText,
                  { color: showCustomPicker ? colors.white : colors.textSecondary },
                ]}
              >
                Custom
              </Text>
            </TouchableOpacity>
          </View>

          {/* Custom Duration Picker Panel */}
          {showCustomPicker && (
            <View style={[styles.customPanel, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}>
              <Text style={[styles.customTitle, { color: colors.textMuted }]}>
                WORK DURATION: {workMinutes} MIN
              </Text>
              <View style={styles.customBtnRow}>
                {[-5, -1, 1, 5].map(delta => (
                  <TouchableOpacity
                    key={delta}
                    style={[styles.customStepBtn, { backgroundColor: colors.card, borderColor: colors.border }]}
                    onPress={() => applyWorkDuration(workMinutes + delta)}
                  >
                    <Text style={[styles.customStepText, { color: colors.textPrimary }]}>
                      {delta > 0 ? `+${delta}m` : `${delta}m`}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {mode === 'pomodoro' && (
                <>
                  <Text style={[styles.customTitle, { color: colors.textMuted, marginTop: 10 }]}>
                    SHORT BREAK (LONG = 2×)
                  </Text>
                  <View style={styles.customBtnRow}>
                    {BREAK_OPTIONS.map(b => {
                      const active = breakMinutes === b;
                      return (
                        <TouchableOpacity
                          key={b}
                          style={[
                            styles.customStepBtn,
                            {
                              backgroundColor: active ? colors.sky : colors.card,
                              borderColor: active ? colors.sky : colors.border,
                            },
                          ]}
                          onPress={() => applyBreakDuration(b)}
                        >
                          <Text
                            style={[
                              styles.customStepText,
                              { color: active ? colors.textOnAccent : colors.textPrimary },
                            ]}
                          >
                            {b}m
                          </Text>
                        </TouchableOpacity>
                      );
                    })}
                  </View>
                </>
              )}
            </View>
          )}

          {/* Progress Ring Clock */}
          <View style={styles.ringWrap}>
            <ProgressRing
              progress={elapsedRatio}
              size={224}
              strokeWidth={12}
              color={ringColor}
              trackColor={colors.surfaceMuted}
              label={formatClock(remainingSec)}
              labelSize={44}
            />
            <Text style={[styles.ringSub, { color: colors.textMuted }]}>
              {linkedHabit
                ? `Linked: ${linkedHabit.icon} ${linkedHabit.name}`
                : mode === 'pomodoro'
                  ? `${workMinutes}m work · ${breakMinutes}m break`
                  : `${workMinutes} min focus session`}
            </Text>
          </View>

          {/* Controls */}
          <View style={styles.controlsRow}>
            <SpringPressable
              onPress={handleReset}
              haptic
              style={{ flex: 1 }}
              contentStyle={[styles.secondaryBtn, { backgroundColor: colors.surfaceMuted, borderColor: colors.border }]}
            >
              <ResetIcon size={17} color={colors.textPrimary} />
              <Text style={[styles.secondaryBtnText, { color: colors.textPrimary }]}>Reset</Text>
            </SpringPressable>

            <SpringPressable
              onPress={handleToggle}
              haptic
              style={{ flex: 1.5 }}
              contentStyle={[styles.primaryBtn, { backgroundColor: ringColor }]}
            >
              {isRunning ? (
                <PauseIcon size={17} color={colors.textOnAccent} />
              ) : (
                <PlayIcon size={17} color={colors.textOnAccent} />
              )}
              <Text style={[styles.primaryBtnText, { color: colors.textOnAccent }]}>
                {isRunning ? 'Pause' : remainingSec === 0 ? 'Restart' : 'Start'}
              </Text>
            </SpringPressable>
          </View>

          <View style={styles.subActionsRow}>
            {mode === 'pomodoro' && (
              <TouchableOpacity style={styles.textActionBtn} onPress={handleSkipPhase}>
                <Text style={[styles.textActionLabel, { color: colors.textMuted }]}>
                  Skip to {phase === 'work' ? 'break' : 'work'} →
                </Text>
              </TouchableOpacity>
            )}
            {remainingSec < totalSec && remainingSec > 0 && (phase === 'work' || mode === 'single') && (
              <TouchableOpacity style={styles.textActionBtn} onPress={handleFinishEarly}>
                <Text style={[styles.textActionLabel, { color: colors.accent }]}>
                  Log early ✓
                </Text>
              </TouchableOpacity>
            )}
          </View>
        </View>

        {/* Link to Habit */}
        {habits.length > 0 && (
          <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Link Habit</Text>
            <View style={styles.chipWrap}>
              <TouchableOpacity
                style={[
                  styles.habitChip,
                  {
                    backgroundColor: !selectedHabitId ? colors.accent : colors.surfaceMuted,
                    borderColor: !selectedHabitId ? colors.accent : colors.border,
                  },
                ]}
                onPress={() => setSelectedHabitId(undefined)}
              >
                <Text
                  style={[
                    styles.habitChipText,
                    { color: !selectedHabitId ? colors.textOnAccent : colors.textSecondary },
                  ]}
                >
                  General
                </Text>
              </TouchableOpacity>
              {habits.map(h => {
                const active = selectedHabitId === h.id;
                return (
                  <TouchableOpacity
                    key={h.id}
                    style={[
                      styles.habitChip,
                      {
                        backgroundColor: active ? h.color : colors.surfaceMuted,
                        borderColor: active ? h.color : colors.border,
                      },
                    ]}
                    onPress={() => setSelectedHabitId(h.id)}
                  >
                    <Text
                      style={[
                        styles.habitChipText,
                        { color: active ? colors.textOnAccent : colors.textSecondary },
                      ]}
                    >
                      {h.icon} {h.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        )}

        {/* Recent Focus Sessions */}
        <View style={[styles.card, { backgroundColor: colors.card, borderColor: colors.border }]}>
          <Text style={[styles.sectionTitle, { color: colors.textPrimary }]}>Recent Sessions</Text>
          {focusSessions.length === 0 ? (
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Complete a focus block to see it logged here.
            </Text>
          ) : (
            focusSessions.slice(0, 6).map(s => {
              const h = s.habitId ? habitMap.get(s.habitId) : undefined;
              return (
                <View key={s.id} style={[styles.sessionRow, { borderBottomColor: colors.border }]}>
                  <Text style={styles.sessionEmoji}>{h?.icon ?? '◎'}</Text>
                  <View style={{ flex: 1 }}>
                    <Text style={[styles.sessionName, { color: colors.textPrimary }]}>
                      {h?.name ?? 'General Focus'}
                    </Text>
                    <Text style={[styles.sessionMeta, { color: colors.textMuted }]}>
                      {s.date} ·{' '}
                      {new Date(s.completedAt).toLocaleTimeString('en-US', {
                        hour: 'numeric',
                        minute: '2-digit',
                      })}
                    </Text>
                  </View>
                  <View style={[styles.minBadge, { backgroundColor: colors.purpleSoft }]}>
                    <Text style={[styles.minBadgeText, { color: colors.purple }]}>{s.minutes}m</Text>
                  </View>
                </View>
              );
            })
          )}
        </View>

        <View style={{ height: 112 }} />
      </ScrollView>

      <CelebrationOverlay
        visible={Boolean(doneBanner)}
        title={doneBanner?.title ?? 'Focus Complete'}
        subtitle={doneBanner?.subtitle ?? ''}
        buttonLabel="Nice"
        onDismiss={() => setDoneBanner(null)}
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
    paddingTop: Platform.OS === 'android' ? 16 : 8,
    maxWidth: 680,
    width: '100%',
    alignSelf: 'center',
  },
  header: {
    marginBottom: Spacing.md,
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
  },
  statsRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 12,
  },
  statCard: {
    flex: 1,
    borderRadius: Radii.lg,
    borderWidth: 1,
    paddingVertical: 13,
    alignItems: 'center',
  },
  statValue: {
    fontSize: 20,
    fontWeight: '900',
    letterSpacing: -0.4,
  },
  statLabel: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.7,
    marginTop: 2,
  },
  modeBar: {
    flexDirection: 'row',
    borderRadius: Radii.pill,
    borderWidth: 1,
    padding: 4,
    marginBottom: 12,
  },
  modeBtn: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  modeBtnText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  timerCard: {
    borderRadius: Radii.xl,
    borderWidth: 1,
    padding: Spacing.md,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  phaseRow: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 14,
  },
  phasePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
    borderWidth: 1,
  },
  phasePillText: {
    fontSize: 10.5,
    fontWeight: '900',
    letterSpacing: 0.8,
  },
  cycleDots: {
    flexDirection: 'row',
    gap: 6,
  },
  cycleDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    borderWidth: 1,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 6,
    marginBottom: 14,
    width: '100%',
  },
  presetChip: {
    flex: 1,
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingVertical: 7,
    alignItems: 'center',
  },
  presetText: {
    fontSize: 12,
    fontWeight: '800',
  },
  customPanel: {
    width: '100%',
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 12,
    marginBottom: 14,
  },
  customTitle: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.8,
    marginBottom: 8,
  },
  customBtnRow: {
    flexDirection: 'row',
    gap: 8,
  },
  customStepBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    borderWidth: 1,
    alignItems: 'center',
  },
  customStepText: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  ringWrap: {
    alignItems: 'center',
    marginVertical: 10,
    gap: 10,
  },
  ringSub: {
    fontSize: 12.5,
    fontWeight: '700',
  },
  controlsRow: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
    marginTop: 10,
  },
  secondaryBtn: {
    flex: 1,
    flexDirection: 'row',
    gap: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  primaryBtn: {
    flex: 1.8,
    flexDirection: 'row',
    gap: 8,
    borderRadius: Radii.pill,
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    fontSize: 15,
    fontWeight: '900',
  },
  subActionsRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 20,
    marginTop: 10,
  },
  textActionBtn: {
    paddingVertical: 4,
  },
  textActionLabel: {
    fontSize: 12.5,
    fontWeight: '800',
  },
  card: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '800',
    marginBottom: 10,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  habitChip: {
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  habitChipText: {
    fontSize: 12,
    fontWeight: '700',
  },
  emptyText: {
    fontSize: 13,
    textAlign: 'center',
    paddingVertical: 12,
  },
  sessionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 10,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  sessionEmoji: {
    fontSize: 18,
  },
  sessionName: {
    fontSize: 14,
    fontWeight: '700',
  },
  sessionMeta: {
    fontSize: 11,
    marginTop: 1,
  },
  minBadge: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  minBadgeText: {
    fontSize: 12,
    fontWeight: '800',
  },
});
