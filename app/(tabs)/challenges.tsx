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
import * as Haptics from 'expo-haptics';
import { useStore } from '../../src/store';
import { Colors, Radii, Spacing } from '../../src/theme';
import ProgressRing from '../../src/components/ProgressRing';
import CelebrationOverlay from '../../src/components/CelebrationOverlay';
import { playChallengeSound } from '../../src/sound';
import { addDays, dateKey, parseDateKey } from '../../src/date';

const DURATIONS = [3, 7, 14, 21, 30];

function formatStartDate(dateStr: string): string {
  // Use parseDateKey so YYYY-MM-DD keys stay on the local calendar date
  return parseDateKey(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

function pastDate(daysAgo: number): string {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  return dateKey(d);
}

export default function ChallengesScreen() {
  const challenges = useStore(s => s.challenges);
  const habits = useStore(s => s.habits);
  const claimChallengeReward = useStore(s => s.claimChallengeReward);
  const addChallenge = useStore(s => s.addChallenge);
  const deleteChallenge = useStore(s => s.deleteChallenge);
  const debugMarkChallengeDay = useStore(s => s.debugMarkChallengeDay);
  const debugResetChallenge = useStore(s => s.debugResetChallenge);
  const debugAddHabitLog = useStore(s => s.debugAddHabitLog);
  const debugFillChallenge = useStore(s => s.debugFillChallenge);

  const [rewardChallenge, setRewardChallenge] = useState<string | null>(null);
  const [showNewChallenge, setShowNewChallenge] = useState(false);
  const [showDevTools, setShowDevTools] = useState(false);
  const [devTapCount, setDevTapCount] = useState(0);

  // New challenge form state
  const [challengeName, setChallengeName] = useState('');
  const [challengeDuration, setChallengeDuration] = useState(7);
  const [selectedHabitIds, setSelectedHabitIds] = useState<string[]>([]);

  const habitMap = useMemo(() => new Map(habits.map(h => [h.id, h])), [habits]);
  const active = useMemo(() => challenges.filter(c => !c.rewardClaimed), [challenges]);
  const past = useMemo(() => challenges.filter(c => c.rewardClaimed), [challenges]);

  const claimReward = (id: string) => {
    claimChallengeReward(id);
    setRewardChallenge(id);
    playChallengeSound();
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const handleDeleteChallenge = (id: string, name: string) => {
    if (Platform.OS === 'web') {
      if (window.confirm(`Delete challenge "${name}"?`)) {
        deleteChallenge(id);
      }
    } else {
      Alert.alert('Delete Challenge', `Delete "${name}"?`, [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Delete', style: 'destructive', onPress: () => deleteChallenge(id) },
      ]);
    }
  };

  const claimedChallenge = rewardChallenge
    ? challenges.find(c => c.id === rewardChallenge)
    : null;

  const handleCreateChallenge = () => {
    if (selectedHabitIds.length === 0) return;
    const name = challengeName.trim() || `${challengeDuration}-Day Challenge`;
    addChallenge(name, selectedHabitIds, challengeDuration);
    setShowNewChallenge(false);
    setChallengeName('');
    setSelectedHabitIds([]);
    setChallengeDuration(7);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
  };

  const toggleHabitSelection = (id: string) => {
    setSelectedHabitIds(prev =>
      prev.includes(id) ? prev.filter(h => h !== id) : [...prev, id],
    );
  };

  const handleTitleTap = () => {
    const next = devTapCount + 1;
    setDevTapCount(next);
    if (next >= 5) {
      setShowDevTools(v => !v);
      setDevTapCount(0);
    }
  };

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <TouchableOpacity onPress={handleTitleTap} activeOpacity={1}>
            <Text style={styles.title}>Challenges</Text>
          </TouchableOpacity>
          <Text style={styles.subtitle}>Stay consistent, earn milestones.</Text>
        </View>

        {/* Dev Tools Panel */}
        {__DEV__ && showDevTools && (
          <View style={styles.devPanel}>
            <Text style={styles.devTitle}>🛠 Dev Tools</Text>
            <Text style={styles.devHint}>Tap title 5× to toggle</Text>
            {active.map(c => (
              <View key={c.id} style={styles.devChallenge}>
                <Text style={styles.devChallengeLabel} numberOfLines={1}>{c.name}</Text>
                <View style={styles.devBtnRow}>
                  {[2, 1, 0].map(daysAgo => (
                    <TouchableOpacity
                      key={daysAgo}
                      style={styles.devBtn}
                      onPress={() => {
                        const date = pastDate(daysAgo);
                        debugMarkChallengeDay(c.id, date);
                        c.habitIds.forEach(hId => debugAddHabitLog(hId, date));
                        Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                      }}
                    >
                      <Text style={styles.devBtnText}>
                        {daysAgo === 0 ? 'Today' : `-${daysAgo}d`}
                      </Text>
                    </TouchableOpacity>
                  ))}
                  <TouchableOpacity
                    style={[styles.devBtn, styles.devBtnFill]}
                    onPress={() => {
                      debugFillChallenge(c.id);
                      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
                    }}
                  >
                    <Text style={styles.devBtnText}>Fill All</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={[styles.devBtn, styles.devBtnReset]}
                    onPress={() => {
                      debugResetChallenge(c.id);
                      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Heavy);
                    }}
                  >
                    <Text style={styles.devBtnText}>Reset</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ))}
            {active.length === 0 && (
              <Text style={styles.devHint}>No active challenges to test.</Text>
            )}
          </View>
        )}

        {active.length === 0 && past.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>🏆</Text>
            <Text style={styles.emptyText}>
              Complete onboarding to start your first 3-day challenge, or create one below!
            </Text>
          </View>
        )}

        {active.map(challenge => {
          const linkedHabits = challenge.habitIds
            .map(id => habitMap.get(id))
            .filter(Boolean);
          const isFullyComplete = challenge.completedDays.length >= challenge.durationDays;
          const color = linkedHabits[0]?.color ?? Colors.accent;

          return (
            <View key={challenge.id} style={[styles.challengeCard, { borderColor: color + '55' }]}>
              <View style={styles.challengeHeader}>
                <View style={styles.challengeHeaderText}>
                  <Text style={styles.challengeName}>{challenge.name}</Text>
                  <Text style={styles.challengeMeta}>
                    Started {formatStartDate(challenge.startDate)} ·{' '}
                    {challenge.completedDays.length}/{challenge.durationDays} days done
                  </Text>
                </View>
                <ProgressRing
                  progress={challenge.completedDays.length / challenge.durationDays}
                  size={52}
                  strokeWidth={4}
                  color={color}
                  label={`${Math.round((challenge.completedDays.length / challenge.durationDays) * 100)}%`}
                />
              </View>

              <View style={styles.chipWrap}>
                {linkedHabits.map(h => h && (
                  <View key={h.id} style={styles.habitChip}>
                    <Text style={styles.habitChipText}>{h.icon} {h.name}</Text>
                  </View>
                ))}
              </View>

              {/* Day circles */}
              <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.dayScroll}>
                <View style={styles.dayRow}>
                  {Array.from({ length: challenge.durationDays }).map((_, i) => {
                    const dayKey = addDays(challenge.startDate, i);
                    const done = challenge.completedDays.includes(dayKey);
                    return (
                      <View
                        key={dayKey}
                        style={[
                          styles.dayCircle,
                          { borderColor: done ? color : Colors.borderStrong },
                          done && { backgroundColor: color },
                        ]}
                      >
                        <Text style={[styles.dayCircleText, done && styles.dayCircleTextDone]}>
                          {done ? '✓' : `${i + 1}`}
                        </Text>
                      </View>
                    );
                  })}
                </View>
              </ScrollView>

              <View style={styles.challengeFooter}>
                {isFullyComplete ? (
                  <TouchableOpacity
                    style={[styles.claimBtn, { backgroundColor: color }]}
                    onPress={() => claimReward(challenge.id)}
                    activeOpacity={0.85}
                  >
                    <Text style={styles.claimBtnText}>🏆 Claim Your Reward!</Text>
                  </TouchableOpacity>
                ) : (
                  <View style={{ flex: 1 }} />
                )}
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => handleDeleteChallenge(challenge.id, challenge.name)}
                >
                  <Text style={styles.deleteBtnText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        {/* Create New Challenge */}
        {habits.length > 0 && !showNewChallenge && (
          <TouchableOpacity
            style={styles.newChallengeBtn}
            onPress={() => setShowNewChallenge(true)}
            activeOpacity={0.85}
          >
            <Text style={styles.newChallengeBtnText}>+ New Challenge</Text>
          </TouchableOpacity>
        )}

        {showNewChallenge && (
          <View style={styles.newChallengeCard}>
            <Text style={styles.newChallengeTitle}>Create Challenge</Text>

            <Text style={styles.formLabel}>NAME</Text>
            <TextInput
              style={styles.formInput}
              placeholder="e.g. 7-Day Focus Sprint"
              placeholderTextColor={Colors.textSubtle}
              value={challengeName}
              onChangeText={setChallengeName}
            />

            <Text style={styles.formLabel}>DURATION</Text>
            <View style={styles.durationRow}>
              {DURATIONS.map(d => (
                <TouchableOpacity
                  key={d}
                  style={[styles.durationChip, challengeDuration === d && styles.durationChipActive]}
                  onPress={() => setChallengeDuration(d)}
                >
                  <Text
                    style={[
                      styles.durationChipText,
                      challengeDuration === d && styles.durationChipTextActive,
                    ]}
                  >
                    {d}d
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.formLabel}>LINKED HABITS</Text>
            <View style={styles.habitSelectList}>
              {habits.map(h => {
                const selected = selectedHabitIds.includes(h.id);
                return (
                  <TouchableOpacity
                    key={h.id}
                    style={[
                      styles.habitSelectRow,
                      selected && { borderColor: h.color, backgroundColor: h.color + '18' },
                    ]}
                    onPress={() => toggleHabitSelection(h.id)}
                  >
                    <Text style={styles.habitSelectText}>{h.icon} {h.name}</Text>
                    <Text style={[styles.habitSelectCheck, selected && { color: h.color }]}>
                      {selected ? '✓' : '○'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.formActions}>
              <TouchableOpacity
                style={styles.cancelFormBtn}
                onPress={() => {
                  setShowNewChallenge(false);
                  setChallengeName('');
                  setSelectedHabitIds([]);
                }}
              >
                <Text style={styles.cancelFormText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.createFormBtn, selectedHabitIds.length === 0 && styles.btnDisabled]}
                onPress={handleCreateChallenge}
                disabled={selectedHabitIds.length === 0}
              >
                <Text style={styles.createFormText}>Start Challenge</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {/* Past Challenges */}
        {past.length > 0 && (
          <View style={styles.pastSection}>
            <Text style={styles.pastHeading}>Completed Challenges</Text>
            {past.map(c => (
              <View key={c.id} style={styles.pastCard}>
                <View style={{ flex: 1 }}>
                  <Text style={styles.pastName}>🏅 {c.name}</Text>
                  <Text style={styles.pastMeta}>
                    {c.durationDays} days · Started {formatStartDate(c.startDate)}
                  </Text>
                </View>
                <TouchableOpacity onPress={() => handleDeleteChallenge(c.id, c.name)}>
                  <Text style={styles.deleteBtnText}>Remove</Text>
                </TouchableOpacity>
              </View>
            ))}
          </View>
        )}

        <View style={{ height: 40 }} />
      </ScrollView>

      <CelebrationOverlay
        visible={Boolean(rewardChallenge)}
        title="Challenge Complete!"
        subtitle={
          claimedChallenge
            ? `You crushed "${claimedChallenge.name}" for ${claimedChallenge.durationDays} days!`
            : 'Amazing consistency!'
        }
        buttonLabel="Awesome!"
        onDismiss={() => setRewardChallenge(null)}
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
    marginBottom: Spacing.lg,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.5,
  },
  subtitle: {
    fontSize: 13,
    color: Colors.textMuted,
    marginTop: 2,
  },
  devPanel: {
    backgroundColor: Colors.card,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.amber,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  devTitle: {
    color: Colors.amber,
    fontWeight: '800',
    fontSize: 14,
  },
  devHint: {
    color: Colors.textSubtle,
    fontSize: 11,
    marginBottom: 8,
  },
  devChallenge: {
    marginTop: 8,
  },
  devChallengeLabel: {
    color: Colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginBottom: 6,
  },
  devBtnRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  devBtn: {
    backgroundColor: Colors.surfaceMuted,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: Radii.sm,
  },
  devBtnFill: {
    borderColor: Colors.accent,
  },
  devBtnReset: {
    borderColor: Colors.rose,
  },
  devBtnText: {
    color: Colors.textPrimary,
    fontSize: 11,
    fontWeight: '700',
  },
  empty: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.xl,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  emptyEmoji: {
    fontSize: 40,
    marginBottom: Spacing.sm,
  },
  emptyText: {
    color: Colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  challengeCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  challengeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.sm,
  },
  challengeHeaderText: {
    flex: 1,
    paddingRight: Spacing.sm,
  },
  challengeName: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  challengeMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: Spacing.md,
  },
  habitChip: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.pill,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  habitChipText: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600',
  },
  dayScroll: {
    marginBottom: Spacing.sm,
  },
  dayRow: {
    flexDirection: 'row',
    gap: 8,
    paddingVertical: 4,
  },
  dayCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceMuted,
  },
  dayCircleText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  dayCircleTextDone: {
    color: Colors.bg,
  },
  challengeFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: Spacing.sm,
    gap: 10,
  },
  claimBtn: {
    flex: 1,
    borderRadius: Radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  claimBtnText: {
    color: Colors.bg,
    fontSize: 14,
    fontWeight: '800',
  },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  deleteBtnText: {
    color: Colors.textSubtle,
    fontSize: 12,
    fontWeight: '600',
  },
  newChallengeBtn: {
    backgroundColor: Colors.accentSoft,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.accent,
    paddingVertical: 14,
    alignItems: 'center',
    marginBottom: Spacing.md,
  },
  newChallengeBtnText: {
    color: Colors.accentBright,
    fontSize: 15,
    fontWeight: '800',
  },
  newChallengeCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1,
    borderColor: Colors.borderStrong,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  newChallengeTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: Colors.textPrimary,
    marginBottom: Spacing.md,
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSubtle,
    letterSpacing: 0.8,
    marginBottom: 6,
    marginTop: Spacing.sm,
  },
  formInput: {
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    color: Colors.textPrimary,
    fontSize: 15,
    paddingHorizontal: Spacing.md,
    paddingVertical: 12,
  },
  durationRow: {
    flexDirection: 'row',
    gap: 8,
  },
  durationChip: {
    flex: 1,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.sm,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingVertical: 8,
    alignItems: 'center',
  },
  durationChipActive: {
    backgroundColor: Colors.accentSoft,
    borderColor: Colors.accent,
  },
  durationChipText: {
    color: Colors.textMuted,
    fontWeight: '700',
    fontSize: 13,
  },
  durationChipTextActive: {
    color: Colors.accentBright,
  },
  habitSelectList: {
    gap: 8,
  },
  habitSelectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: 10,
  },
  habitSelectText: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '600',
  },
  habitSelectCheck: {
    color: Colors.textSubtle,
    fontSize: 16,
    fontWeight: '800',
  },
  formActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: Spacing.lg,
  },
  cancelFormBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  cancelFormText: {
    color: Colors.textMuted,
    fontWeight: '700',
  },
  createFormBtn: {
    flex: 1,
    backgroundColor: Colors.accent,
    borderRadius: Radii.md,
    paddingVertical: 12,
    alignItems: 'center',
  },
  createFormText: {
    color: Colors.white,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  pastSection: {
    marginTop: Spacing.sm,
  },
  pastHeading: {
    fontSize: 14,
    fontWeight: '700',
    color: Colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: Spacing.sm,
  },
  pastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: Radii.md,
    borderWidth: 1,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: 8,
  },
  pastName: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  pastMeta: {
    fontSize: 12,
    color: Colors.textMuted,
    marginTop: 2,
  },
});
