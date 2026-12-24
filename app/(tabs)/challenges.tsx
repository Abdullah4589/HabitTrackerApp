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
import { Radii, Spacing } from '../../src/theme';
import { useTheme } from '../../src/useTheme';
import ProgressRing from '../../src/components/ProgressRing';
import CelebrationOverlay from '../../src/components/CelebrationOverlay';
import { PlusIcon, TrashIcon } from '../../src/components/Icons';
import { playChallengeSound } from '../../src/sound';
import { addDays, parseDateKey } from '../../src/date';

const DURATIONS = [3, 7, 14, 21, 30];

function formatStartDate(dateStr: string): string {
  return parseDateKey(dateStr).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
}

export default function ChallengesScreen() {
  const { colors } = useTheme();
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
    const name = challengeName.trim() || `${challengeDuration}-Day Sprint`;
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
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.headerRow}>
          <View>
            <Text style={[styles.kicker, { color: colors.textMuted }]}>MILESTONE SPRINTS</Text>
            <Text style={[styles.title, { color: colors.textPrimary }]}>Quests</Text>
          </View>
          <TouchableOpacity
            style={[styles.newBtn, { backgroundColor: colors.accent }]}
            onPress={() => setShowNewChallenge(v => !v)}
            activeOpacity={0.85}
          >
            <PlusIcon size={16} color={colors.textOnAccent} />
            <Text style={[styles.newBtnText, { color: colors.textOnAccent }]}>
              {showNewChallenge ? 'Close' : 'New Quest'}
            </Text>
          </TouchableOpacity>
        </View>

        {/* Inline New Quest Builder */}
        {showNewChallenge && (
          <View style={[styles.builderCard, { backgroundColor: colors.card, borderColor: colors.accent + '66' }]}>
            <Text style={[styles.label, { color: colors.textMuted }]}>QUEST NAME</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.surfaceMuted,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
              placeholder="e.g. 14-Day Focus Sprint"
              placeholderTextColor={colors.textSubtle}
              value={challengeName}
              onChangeText={setChallengeName}
            />

            <Text style={[styles.label, { color: colors.textMuted, marginTop: 12 }]}>DURATION</Text>
            <View style={styles.durRow}>
              {DURATIONS.map(d => {
                const activeDur = challengeDuration === d;
                return (
                  <TouchableOpacity
                    key={d}
                    style={[
                      styles.durChip,
                      {
                        backgroundColor: activeDur ? colors.accent : colors.surfaceMuted,
                        borderColor: activeDur ? colors.accent : colors.border,
                      },
                    ]}
                    onPress={() => setChallengeDuration(d)}
                  >
                    <Text
                      style={[
                        styles.durChipText,
                        { color: activeDur ? colors.textOnAccent : colors.textSecondary },
                      ]}
                    >
                      {d}d
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <Text style={[styles.label, { color: colors.textMuted, marginTop: 12 }]}>LINKED HABITS</Text>
            {habits.length === 0 ? (
              <Text style={[styles.helperText, { color: colors.textMuted }]}>
                Create a habit on Today first to start a quest.
              </Text>
            ) : (
              <View style={styles.habitChipWrap}>
                {habits.map(h => {
                  const sel = selectedHabitIds.includes(h.id);
                  return (
                    <TouchableOpacity
                      key={h.id}
                      style={[
                        styles.habitChip,
                        {
                          backgroundColor: sel ? h.color + '25' : colors.surfaceMuted,
                          borderColor: sel ? h.color : colors.border,
                        },
                      ]}
                      onPress={() => toggleHabitSelection(h.id)}
                    >
                      <Text
                        style={[
                          styles.habitChipText,
                          { color: sel ? h.color : colors.textSecondary },
                        ]}
                      >
                        {h.icon} {h.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}

            <TouchableOpacity
              style={[
                styles.createBtn,
                {
                  backgroundColor: selectedHabitIds.length > 0 ? colors.accent : colors.surfaceMuted,
                },
              ]}
              onPress={handleCreateChallenge}
              disabled={selectedHabitIds.length === 0}
            >
              <Text
                style={[
                  styles.createBtnText,
                  { color: selectedHabitIds.length > 0 ? colors.textOnAccent : colors.textSubtle },
                ]}
              >
                Launch Quest
              </Text>
            </TouchableOpacity>
          </View>
        )}

        {active.length === 0 && past.length === 0 && !showNewChallenge && (
          <View style={[styles.emptyCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <Text style={[styles.emptyTitle, { color: colors.textPrimary }]}>No active quests</Text>
            <Text style={[styles.emptyText, { color: colors.textMuted }]}>
              Launch a 3, 7, or 30-day sprint to lock in consistency.
            </Text>
          </View>
        )}

        {/* Active Quests */}
        {active.map(challenge => {
          const linkedHabits = challenge.habitIds
            .map(id => habitMap.get(id))
            .filter(Boolean);
          const isFullyComplete = challenge.completedDays.length >= challenge.durationDays;
          const color = linkedHabits[0]?.color ?? colors.accent;
          const progress = Math.min(1, challenge.completedDays.length / Math.max(1, challenge.durationDays));

          return (
            <View
              key={challenge.id}
              style={[
                styles.challengeCard,
                { backgroundColor: colors.card, borderColor: isFullyComplete ? color : colors.border },
              ]}
            >
              <View style={styles.challengeHeader}>
                <View style={{ flex: 1, paddingRight: 10 }}>
                  <Text style={[styles.challengeName, { color: colors.textPrimary }]}>
                    {challenge.name}
                  </Text>
                  <Text style={[styles.challengeMeta, { color: colors.textMuted }]}>
                    Started {formatStartDate(challenge.startDate)} · {challenge.completedDays.length}/
                    {challenge.durationDays} days
                  </Text>
                </View>
                <ProgressRing
                  progress={progress}
                  size={56}
                  strokeWidth={6}
                  color={color}
                  trackColor={colors.surfaceMuted}
                  label={`${Math.round(progress * 100)}%`}
                  labelSize={12}
                />
              </View>

              {/* Day cells strip */}
              <View style={styles.daysGrid}>
                {Array.from({ length: Math.min(challenge.durationDays, 14) }).map((_, i) => {
                  const targetDate = addDays(challenge.startDate, i);
                  const done = challenge.completedDays.includes(targetDate);
                  return (
                    <View
                      key={i}
                      style={[
                        styles.dayCell,
                        {
                          backgroundColor: done ? color : colors.surfaceMuted,
                          borderColor: done ? color : colors.border,
                        },
                      ]}
                    >
                      <Text
                        style={[
                          styles.dayCellText,
                          { color: done ? colors.textOnAccent : colors.textSubtle },
                        ]}
                      >
                        {i + 1}
                      </Text>
                    </View>
                  );
                })}
              </View>

              <View style={styles.cardFooter}>
                {isFullyComplete ? (
                  <TouchableOpacity
                    style={[styles.claimBtn, { backgroundColor: color }]}
                    onPress={() => claimReward(challenge.id)}
                  >
                    <Text style={[styles.claimBtnText, { color: colors.textOnAccent }]}>
                      Claim Milestone
                    </Text>
                  </TouchableOpacity>
                ) : (
                  <Text style={[styles.linkedSummary, { color: colors.textMuted }]} numberOfLines={1}>
                    {linkedHabits.map(h => `${h!.icon} ${h!.name}`).join(' · ') || 'Custom quest'}
                  </Text>
                )}

                <TouchableOpacity
                  style={[styles.deleteBtn, { backgroundColor: colors.dangerSoft }]}
                  onPress={() => handleDeleteChallenge(challenge.id, challenge.name)}
                >
                  <TrashIcon size={14} color={colors.rose} />
                </TouchableOpacity>
              </View>
            </View>
          );
        })}

        {/* Completed Quests */}
        {past.length > 0 && (
          <View style={styles.completedSection}>
            <Text style={[styles.sectionLabel, { color: colors.textMuted }]}>COMPLETED</Text>
            {past.map(c => (
              <View
                key={c.id}
                style={[styles.pastCard, { backgroundColor: colors.card, borderColor: colors.border }]}
              >
                <View style={{ flex: 1 }}>
                  <Text style={[styles.pastName, { color: colors.textPrimary }]}>{c.name}</Text>
                  <Text style={[styles.pastMeta, { color: colors.textMuted }]}>
                    {c.durationDays} days · Completed
                  </Text>
                </View>
                <View style={[styles.donePill, { backgroundColor: colors.mintSoft }]}>
                  <Text style={[styles.donePillText, { color: colors.mint }]}>Done</Text>
                </View>
              </View>
            ))}
          </View>
        )}

        <View style={{ height: 112 }} />
      </ScrollView>

      <CelebrationOverlay
        visible={Boolean(rewardChallenge)}
        title="Quest Complete"
        subtitle={
          claimedChallenge
            ? `You finished "${claimedChallenge.name}" across ${claimedChallenge.durationDays} days.`
            : 'Milestone unlocked!'
        }
        buttonLabel="Awesome"
        onDismiss={() => setRewardChallenge(null)}
      />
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
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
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
  newBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: Radii.pill,
  },
  newBtnText: {
    fontSize: 12.5,
    fontWeight: '900',
  },
  builderCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: Spacing.md,
  },
  label: {
    fontSize: 10.5,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  input: {
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: 13,
    paddingVertical: 11,
    fontSize: 14,
    fontWeight: '700',
  },
  durRow: {
    flexDirection: 'row',
    gap: 8,
  },
  durChip: {
    flex: 1,
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingVertical: 8,
    alignItems: 'center',
  },
  durChipText: {
    fontSize: 12,
    fontWeight: '800',
  },
  helperText: {
    fontSize: 12.5,
    marginBottom: 8,
  },
  habitChipWrap: {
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
  createBtn: {
    borderRadius: Radii.pill,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 14,
  },
  createBtnText: {
    fontSize: 14,
    fontWeight: '900',
  },
  emptyCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.lg,
    alignItems: 'center',
    gap: 6,
  },
  emptyTitle: { fontSize: 16, fontWeight: '800' },
  emptyText: { fontSize: 13, textAlign: 'center', lineHeight: 19 },
  challengeCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: Spacing.md,
    marginBottom: 12,
  },
  challengeHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  challengeName: {
    fontSize: 17,
    fontWeight: '900',
    letterSpacing: -0.3,
  },
  challengeMeta: {
    fontSize: 12,
    fontWeight: '600',
    marginTop: 2,
  },
  daysGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 12,
  },
  dayCell: {
    width: 28,
    height: 28,
    borderRadius: 8,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayCellText: {
    fontSize: 11,
    fontWeight: '800',
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  linkedSummary: {
    flex: 1,
    fontSize: 12,
    fontWeight: '600',
  },
  claimBtn: {
    flex: 1,
    borderRadius: Radii.pill,
    paddingVertical: 10,
    alignItems: 'center',
  },
  claimBtnText: {
    fontSize: 13,
    fontWeight: '900',
  },
  deleteBtn: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  completedSection: {
    marginTop: 10,
  },
  sectionLabel: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  pastCard: {
    flexDirection: 'row',
    alignItems: 'center',
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 14,
    marginBottom: 8,
  },
  pastName: { fontSize: 14.5, fontWeight: '800' },
  pastMeta: { fontSize: 12, marginTop: 2 },
  donePill: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  donePillText: {
    fontSize: 11.5,
    fontWeight: '800',
  },
});
