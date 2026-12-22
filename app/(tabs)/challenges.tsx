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
import { Colors, Radii, Shadows, Spacing } from '../../src/theme';
import ProgressRing from '../../src/components/ProgressRing';
import CelebrationOverlay from '../../src/components/CelebrationOverlay';
import { playChallengeSound } from '../../src/sound';
import { addDays, parseDateKey } from '../../src/date';

const DURATIONS = [3, 7, 14, 21, 30];

function formatStartDate(dateStr: string): string {
  return parseDateKey(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function ChallengesScreen() {
  const challenges = useStore(s => s.challenges);
  const habits = useStore(s => s.habits);
  const claimChallengeReward = useStore(s => s.claimChallengeReward);
  const addChallenge = useStore(s => s.addChallenge);
  const deleteChallenge = useStore(s => s.deleteChallenge);

  const [rewardChallenge, setRewardChallenge] = useState<string | null>(null);
  const [showNewChallenge, setShowNewChallenge] = useState(false);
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
      if (window.confirm(`Delete quest "${name}"?`)) deleteChallenge(id);
    } else {
      Alert.alert('Delete Quest', `Delete "${name}"?`, [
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
    const name = challengeName.trim() || `${challengeDuration}-Day Wellness Quest`;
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

  return (
    <SafeAreaView style={styles.safe}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Text style={styles.title}>Quests 🏆</Text>
          <Text style={styles.subtitle}>Stay consistent, unlock joyful milestones.</Text>
        </View>

        {active.length === 0 && past.length === 0 && (
          <View style={styles.empty}>
            <Text style={styles.emptyEmoji}>🎯</Text>
            <Text style={styles.emptyTitle}>No quests yet</Text>
            <Text style={styles.emptyText}>
              Create your first challenge below and stack consecutive wins!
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
            <View
              key={challenge.id}
              style={[styles.challengeCard, { borderColor: color + '55', backgroundColor: color + '0D' }]}
            >
              <View style={styles.challengeHeader}>
                <View style={styles.challengeHeaderText}>
                  <Text style={styles.challengeName}>{challenge.name}</Text>
                  <Text style={styles.challengeMeta}>
                    Started {formatStartDate(challenge.startDate)} · {challenge.completedDays.length}/{challenge.durationDays} days
                  </Text>
                </View>
                <ProgressRing
                  progress={challenge.completedDays.length / challenge.durationDays}
                  size={56}
                  strokeWidth={6}
                  color={color}
                  trackColor={Colors.white}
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

        {habits.length > 0 && !showNewChallenge && (
          <TouchableOpacity
            style={styles.newChallengeBtn}
            onPress={() => setShowNewChallenge(true)}
            activeOpacity={0.85}
          >
            <Text style={styles.newChallengeBtnText}>+ Start a New Quest</Text>
          </TouchableOpacity>
        )}

        {showNewChallenge && (
          <View style={styles.newChallengeCard}>
            <Text style={styles.newChallengeTitle}>Create Quest ✨</Text>

            <Text style={styles.formLabel}>NAME</Text>
            <TextInput
              style={styles.formInput}
              placeholder="e.g. 7-Day Morning Glow"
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
                <Text style={styles.createFormText}>Launch Quest 🚀</Text>
              </TouchableOpacity>
            </View>
          </View>
        )}

        {past.length > 0 && (
          <View style={styles.pastSection}>
            <Text style={styles.pastHeading}>Completed Quests</Text>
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
        title="Quest Complete! 🏆"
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
  empty: {
    backgroundColor: Colors.card,
    borderRadius: Radii.xl,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.xl,
    alignItems: 'center',
    marginBottom: Spacing.md,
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
    color: Colors.textMuted,
    fontSize: 14,
    textAlign: 'center',
    lineHeight: 20,
  },
  challengeCard: {
    borderRadius: Radii.xl,
    borderWidth: 1.5,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.card,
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
    fontSize: 18,
    fontWeight: '900',
    color: Colors.textPrimary,
  },
  challengeMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    fontWeight: '600',
    marginTop: 2,
  },
  chipWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: Spacing.md,
  },
  habitChip: {
    backgroundColor: Colors.white,
    borderRadius: Radii.pill,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  habitChipText: {
    fontSize: 12,
    color: Colors.textPrimary,
    fontWeight: '700',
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
    width: 36,
    height: 36,
    borderRadius: 18,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
  },
  dayCircleText: {
    fontSize: 12,
    fontWeight: '800',
    color: Colors.textSecondary,
  },
  dayCircleTextDone: {
    color: Colors.white,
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
    borderRadius: Radii.pill,
    paddingVertical: 13,
    alignItems: 'center',
  },
  claimBtnText: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '900',
  },
  deleteBtn: {
    paddingHorizontal: 10,
    paddingVertical: 8,
  },
  deleteBtnText: {
    color: Colors.textMuted,
    fontSize: 12,
    fontWeight: '700',
  },
  newChallengeBtn: {
    backgroundColor: Colors.amber,
    borderRadius: Radii.pill,
    paddingVertical: 15,
    alignItems: 'center',
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  newChallengeBtnText: {
    color: Colors.white,
    fontSize: 15,
    fontWeight: '900',
  },
  newChallengeCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.xl,
    borderWidth: 1.5,
    borderColor: Colors.border,
    padding: Spacing.md,
    marginBottom: Spacing.md,
    ...Shadows.card,
  },
  newChallengeTitle: {
    fontSize: 18,
    fontWeight: '900',
    color: Colors.textPrimary,
    marginBottom: Spacing.sm,
  },
  formLabel: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSubtle,
    letterSpacing: 0.8,
    marginBottom: 6,
    marginTop: Spacing.sm,
  },
  formInput: {
    backgroundColor: Colors.bg,
    borderRadius: Radii.md,
    borderWidth: 1.5,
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
    borderRadius: Radii.pill,
    paddingVertical: 9,
    alignItems: 'center',
  },
  durationChipActive: {
    backgroundColor: Colors.amber,
  },
  durationChipText: {
    color: Colors.textSecondary,
    fontWeight: '800',
    fontSize: 13,
  },
  durationChipTextActive: {
    color: Colors.white,
  },
  habitSelectList: {
    gap: 8,
  },
  habitSelectRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    backgroundColor: Colors.bg,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingVertical: 11,
  },
  habitSelectText: {
    color: Colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  habitSelectCheck: {
    color: Colors.textSubtle,
    fontSize: 16,
    fontWeight: '900',
  },
  formActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: Spacing.lg,
  },
  cancelFormBtn: {
    flex: 1,
    backgroundColor: Colors.surfaceMuted,
    borderRadius: Radii.pill,
    paddingVertical: 13,
    alignItems: 'center',
  },
  cancelFormText: {
    color: Colors.textSecondary,
    fontWeight: '800',
  },
  createFormBtn: {
    flex: 2,
    backgroundColor: Colors.accent,
    borderRadius: Radii.pill,
    paddingVertical: 13,
    alignItems: 'center',
  },
  createFormText: {
    color: Colors.white,
    fontWeight: '900',
  },
  btnDisabled: {
    opacity: 0.4,
  },
  pastSection: {
    marginTop: Spacing.sm,
  },
  pastHeading: {
    fontSize: 13,
    fontWeight: '800',
    color: Colors.textSubtle,
    textTransform: 'uppercase',
    letterSpacing: 0.7,
    marginBottom: Spacing.sm,
  },
  pastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.butterSoft,
    borderRadius: Radii.lg,
    padding: Spacing.md,
    marginBottom: 8,
  },
  pastName: {
    fontSize: 15,
    fontWeight: '800',
    color: Colors.textPrimary,
  },
  pastMeta: {
    fontSize: 12,
    color: Colors.textSecondary,
    marginTop: 2,
  },
});
