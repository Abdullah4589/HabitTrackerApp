import React, { useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { HABIT_CATEGORIES, Habit, HabitCategory, HabitLog, HabitSchedule } from '../types';
import { Radii, Shadows, Spacing } from '../theme';
import { useTheme } from '../useTheme';
import { formatScheduleLabel } from '../schedules';
import ParticleBurst from './ParticleBurst';
import {
  BellIcon,
  CheckIcon,
  EditIcon,
  FlameIcon,
  FocusIcon,
  PlusIcon,
  TrashIcon,
} from './Icons';
import { playChime } from '../sound';

interface Props {
  habit: Habit;
  log?: HabitLog;
  streak: number;
  category?: HabitCategory;
  schedule?: HabitSchedule;
  isScheduledToday?: boolean;
  onLog: () => 'incremented' | 'completed' | 'already_done';
  onUnlog: () => void;
  onFocus?: () => void;
  onEdit?: () => void;
  onLongPress?: () => void;
  onDelete?: () => void;
}

function formatReminder(hour?: number, minute?: number): string | null {
  if (hour === undefined) return null;
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = hour === 0 ? 12 : hour > 12 ? hour - 12 : hour;
  const displayMin = String(minute ?? 0).padStart(2, '0');
  return `${displayHour}:${displayMin} ${period}`;
}

function HabitCard({
  habit,
  log,
  streak,
  category,
  schedule,
  isScheduledToday = true,
  onLog,
  onUnlog,
  onFocus,
  onEdit,
  onLongPress,
  onDelete,
}: Props) {
  const { colors } = useTheme();
  const scale = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const [burst, setBurst] = useState(false);

  const completedCount = log?.completedCount ?? 0;
  const isComplete = completedCount >= habit.targetCount;
  const ratio = habit.targetCount > 0 ? Math.min(1, completedCount / habit.targetCount) : 0;
  const reminderLabel = formatReminder(habit.reminderHour, habit.reminderMinute);
  const catMeta = category ? HABIT_CATEGORIES.find(c => c.key === category) : undefined;
  const scheduleLabel = schedule && schedule.length > 0 && schedule.length < 7 ? formatScheduleLabel(schedule) : null;

  const triggerReward = () => {
    setBurst(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playChime();

    Animated.sequence([
      Animated.spring(scale, { toValue: 1.025, useNativeDriver: true, tension: 220, friction: 7 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 150, friction: 8 }),
    ]).start();

    Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 160, useNativeDriver: false }),
      Animated.timing(glow, { toValue: 0, duration: 500, useNativeDriver: false }),
    ]).start();
  };

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.975, duration: 55, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 110, useNativeDriver: true }),
    ]).start();

    if (isComplete) {
      onUnlog();
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      return;
    }

    const result = onLog();
    if (result === 'completed') {
      triggerReward();
    } else if (result === 'incremented') {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
  };

  const borderColor = glow.interpolate({
    inputRange: [0, 1],
    outputRange: [isComplete ? habit.color + '66' : colors.border, habit.color],
  });

  return (
    <Animated.View style={{ transform: [{ scale }], opacity: isScheduledToday ? 1 : 0.62 }}>
      <Animated.View
        style={[
          styles.card,
          {
            borderColor,
            backgroundColor: isComplete ? colors.cardDone : colors.card,
          },
        ]}
      >
        {/* Subtle completion state without loud neon rails */}
        <ParticleBurst trigger={burst} onDone={() => setBurst(false)} />

        <View style={styles.body}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handlePress}
            onLongPress={onLongPress ?? onEdit}
            style={styles.mainContent}
          >
            <View style={styles.left}>
              <View
                style={[
                  styles.iconTile,
                  {
                    backgroundColor: isComplete ? habit.color + '28' : colors.surfaceMuted,
                    borderColor: isComplete ? habit.color + '55' : colors.border,
                  },
                ]}
              >
                <Text style={styles.icon}>{habit.icon}</Text>
              </View>

              <View style={styles.info}>
                <Text
                  style={[
                    styles.name,
                    { color: isComplete ? colors.textMuted : colors.textPrimary },
                    isComplete && styles.nameDone,
                  ]}
                  numberOfLines={1}
                >
                  {habit.name}
                </Text>

                <View style={styles.metaRow}>
                  <View style={[styles.metaChip, { backgroundColor: colors.surfaceMuted }]}>
                    <FlameIcon size={11} color={streak > 0 ? colors.amber : colors.textSubtle} />
                    <Text style={[styles.metaText, { color: colors.textSecondary }]}>{streak}d</Text>
                  </View>

                  {catMeta && (
                    <View style={[styles.metaChip, { backgroundColor: catMeta.color + '1C' }]}>
                      <View style={[styles.catDot, { backgroundColor: catMeta.color }]} />
                      <Text style={[styles.metaText, { color: catMeta.color }]}>{catMeta.label}</Text>
                    </View>
                  )}

                  {scheduleLabel && (
                    <View style={[styles.metaChip, { backgroundColor: colors.surfaceMuted }]}>
                      <Text style={[styles.metaText, { color: colors.textMuted }]}>{scheduleLabel}</Text>
                    </View>
                  )}

                  {reminderLabel && (
                    <View style={styles.inlineMeta}>
                      <BellIcon size={11} color={colors.textSubtle} />
                      <Text style={[styles.metaSubtle, { color: colors.textSubtle }]}>{reminderLabel}</Text>
                    </View>
                  )}

                  {habit.type === 'volume' && (
                    <Text style={[styles.volumeCounter, { color: habit.color }]}>
                      {completedCount}/{habit.targetCount}
                    </Text>
                  )}
                </View>

                {habit.type === 'volume' && (
                  <View style={[styles.miniBarBg, { backgroundColor: colors.surfaceMuted }]}>
                    <View
                      style={[
                        styles.miniBarFill,
                        { width: `${Math.round(ratio * 100)}%`, backgroundColor: habit.color },
                      ]}
                    />
                  </View>
                )}
              </View>
            </View>

            {/* Completion Trigger */}
            {habit.type === 'daily' ? (
              <View
                style={[
                  styles.checkBox,
                  {
                    borderColor: isComplete ? habit.color : colors.borderStrong,
                    backgroundColor: isComplete ? habit.color : colors.surfaceMuted,
                  },
                ]}
              >
                {isComplete && <CheckIcon size={16} color={colors.textOnAccent} />}
              </View>
            ) : (
              <View
                style={[
                  styles.checkBox,
                  {
                    borderColor: habit.color,
                    backgroundColor: isComplete ? habit.color : habit.color + '20',
                  },
                ]}
              >
                {isComplete ? (
                  <CheckIcon size={16} color={colors.textOnAccent} />
                ) : (
                  <PlusIcon size={16} color={habit.color} />
                )}
              </View>
            )}
          </TouchableOpacity>

          {(onFocus || onEdit || onDelete) && (
            <View style={[styles.actionBar, { borderTopColor: colors.border }]}>
              {onFocus && (
                <TouchableOpacity
                  style={[styles.focusChip, { backgroundColor: colors.purpleSoft }]}
                  onPress={onFocus}
                  activeOpacity={0.75}
                  accessibilityLabel={`Focus on ${habit.name}`}
                >
                  <FocusIcon size={12} color={colors.purple} strokeWidth={2.2} />
                  <Text style={[styles.focusChipText, { color: colors.purple }]}>Focus</Text>
                </TouchableOpacity>
              )}
              {!isScheduledToday && (
                <Text style={[styles.offDayTag, { color: colors.textSubtle }]}>Rest day</Text>
              )}
              <View style={{ flex: 1 }} />
              {onEdit && (
                <TouchableOpacity
                  style={[styles.iconActionBtn, { backgroundColor: colors.surfaceMuted }]}
                  onPress={onEdit}
                  activeOpacity={0.75}
                  accessibilityLabel={`Edit ${habit.name}`}
                >
                  <EditIcon size={13} color={colors.textMuted} />
                </TouchableOpacity>
              )}
              {onDelete && (
                <TouchableOpacity
                  style={[styles.iconActionBtn, { backgroundColor: colors.dangerSoft }]}
                  onPress={onDelete}
                  activeOpacity={0.75}
                  accessibilityLabel={`Delete ${habit.name}`}
                >
                  <TrashIcon size={13} color={colors.rose} />
                </TouchableOpacity>
              )}
            </View>
          )}
        </View>
      </Animated.View>
    </Animated.View>
  );
}

export default React.memo(HabitCard);

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    borderRadius: Radii.lg,
    marginBottom: 10,
    borderWidth: 1,
    overflow: 'hidden',
    ...Shadows.card,
  },
  body: {
    flex: 1,
  },
  mainContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingVertical: 14,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
    paddingRight: Spacing.sm,
  },
  iconTile: {
    width: 42,
    height: 42,
    borderRadius: Radii.md,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 20,
  },
  info: {
    flex: 1,
    gap: 5,
  },
  name: {
    fontSize: 15.5,
    fontWeight: '600',
    letterSpacing: -0.2,
  },
  nameDone: {
    textDecorationLine: 'line-through',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  catDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  metaText: {
    fontSize: 11,
    fontWeight: '600',
  },
  inlineMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
  },
  metaSubtle: {
    fontSize: 11,
    fontWeight: '500',
  },
  volumeCounter: {
    fontSize: 11.5,
    fontWeight: '700',
  },
  miniBarBg: {
    height: 5,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    marginTop: 2,
  },
  miniBarFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  checkBox: {
    width: 32,
    height: 32,
    borderRadius: Radii.pill,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  focusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  focusChipText: {
    fontSize: 11.5,
    fontWeight: '600',
  },
  offDayTag: {
    fontSize: 11.5,
    fontWeight: '500',
  },
  iconActionBtn: {
    width: 28,
    height: 28,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
