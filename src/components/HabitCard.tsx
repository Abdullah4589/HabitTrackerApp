import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { HABIT_CATEGORIES, Habit, HabitCategory, HabitLog, HabitSchedule } from '../types';
import { concentricRadius, Radii, Shadows, Spacing, Typography } from '../theme';
import { useTheme } from '../useTheme';
import { springTo, useReducedMotion } from '../motion';
import { formatScheduleLabel } from '../schedules';
import ParticleBurst from './ParticleBurst';
import SpringPressable from './motion/SpringPressable';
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

const CARD_RADIUS = 22;
const CARD_PADDING = 12;
const ICON_RADIUS = concentricRadius(CARD_RADIUS, CARD_PADDING); // 10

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
  const reducedMotion = useReducedMotion();

  const completedCount = log?.completedCount ?? 0;
  const isComplete = completedCount >= habit.targetCount;
  const ratio = habit.targetCount > 0 ? Math.min(1, completedCount / habit.targetCount) : 0;
  const reminderLabel = formatReminder(habit.reminderHour, habit.reminderMinute);
  const catMeta = category ? HABIT_CATEGORIES.find(c => c.key === category) : undefined;
  const scheduleLabel =
    schedule && schedule.length > 0 && schedule.length < 7
      ? formatScheduleLabel(schedule)
      : null;

  const cardScale = useRef(new Animated.Value(1)).current;
  const checkPop = useRef(new Animated.Value(1)).current;
  const doneProgress = useRef(new Animated.Value(isComplete ? 1 : 0)).current;
  const ratioAnim = useRef(new Animated.Value(ratio)).current;
  const [burst, setBurst] = useState(false);

  // Crossfade state swap (`xswap`) for completion state
  useEffect(() => {
    springTo(doneProgress, isComplete ? 1 : 0, 'soft', {
      useNativeDriver: false,
      reducedMotion,
    }).start();
  }, [isComplete, doneProgress, reducedMotion]);

  // Smooth spring-driven volume bar
  useEffect(() => {
    springTo(ratioAnim, ratio, 'soft', {
      useNativeDriver: false,
      reducedMotion,
    }).start();
  }, [ratio, ratioAnim, reducedMotion]);

  const triggerReward = () => {
    setBurst(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playChime();

    if (!reducedMotion) {
      checkPop.setValue(0.76);
      springTo(checkPop, 1, 'pop', { useNativeDriver: true, reducedMotion }).start();
    }
  };

  const handlePressIn = () => {
    springTo(cardScale, 0.98, 'follow', { useNativeDriver: true, reducedMotion }).start();
  };

  const handlePressOut = () => {
    springTo(cardScale, 1, 'settle', { useNativeDriver: true, reducedMotion }).start();
  };

  const handlePress = () => {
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
      if (!reducedMotion) {
        checkPop.setValue(0.86);
        springTo(checkPop, 1, 'pop', { useNativeDriver: true, reducedMotion }).start();
      }
    }
  };

  const checkOpacity = doneProgress;
  const pendingOpacity = doneProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0],
  });

  const borderColor = doneProgress.interpolate({
    inputRange: [0, 1],
    outputRange: [colors.border, habit.color + '66'],
  });

  return (
    <Animated.View style={{ transform: [{ scale: cardScale }], opacity: isScheduledToday ? 1 : 0.62 }}>
      <Animated.View
        style={[
          styles.card,
          {
            borderColor,
            backgroundColor: isComplete ? colors.cardDone : colors.card,
          },
        ]}
      >
        <ParticleBurst trigger={burst} color={habit.color} onDone={() => setBurst(false)} />

        <View style={styles.body}>
          <Pressable
            onPressIn={handlePressIn}
            onPressOut={handlePressOut}
            onPress={handlePress}
            onLongPress={onLongPress ?? onEdit}
            style={styles.mainContent}
          >
            <View style={styles.left}>
              <View
                style={[
                  styles.iconTile,
                  {
                    backgroundColor: isComplete ? habit.color + '20' : colors.surfaceMuted,
                    borderColor: isComplete ? habit.color + '4D' : colors.border,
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
                    <Text style={[styles.metaText, Typography.tabularNums, { color: colors.textSecondary }]}>
                      {streak}d
                    </Text>
                  </View>

                  {catMeta && (
                    <View style={[styles.metaChip, { backgroundColor: catMeta.color + '18' }]}>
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
                      <Text style={[styles.metaSubtle, Typography.tabularNums, { color: colors.textSubtle }]}>
                        {reminderLabel}
                      </Text>
                    </View>
                  )}

                  {habit.type === 'volume' && (
                    <Text style={[styles.volumeCounter, Typography.tabularNums, { color: habit.color }]}>
                      {completedCount}/{habit.targetCount}
                    </Text>
                  )}
                </View>

                {habit.type === 'volume' && (
                  <View style={[styles.miniBarBg, { backgroundColor: colors.surfaceMuted }]}>
                    <Animated.View
                      style={[
                        styles.miniBarFill,
                        {
                          backgroundColor: habit.color,
                          width: ratioAnim.interpolate({
                            inputRange: [0, 1],
                            outputRange: ['0%', '100%'],
                            extrapolate: 'clamp',
                          }),
                        },
                      ]}
                    />
                  </View>
                )}
              </View>
            </View>

            {/* Crossfade + Pop Completion Trigger */}
            <Animated.View
              style={[
                styles.checkBox,
                {
                  transform: [{ scale: checkPop }],
                  borderColor:
                    habit.type === 'volume'
                      ? habit.color
                      : isComplete
                        ? habit.color
                        : colors.borderStrong,
                  backgroundColor: isComplete
                    ? habit.color
                    : habit.type === 'volume'
                      ? habit.color + '18'
                      : colors.surfaceMuted,
                },
              ]}
            >
              <Animated.View style={[styles.checkLayer, { opacity: checkOpacity }]}>
                <CheckIcon size={16} color={colors.textOnAccent} />
              </Animated.View>
              {habit.type === 'volume' && (
                <Animated.View style={[styles.checkLayer, { opacity: pendingOpacity }]}>
                  <PlusIcon size={16} color={habit.color} />
                </Animated.View>
              )}
            </Animated.View>
          </Pressable>

          {(onFocus || onEdit || onDelete) && (
            <View style={[styles.actionBar, { borderTopColor: colors.border }]}>
              {onFocus && (
                <SpringPressable
                  onPress={onFocus}
                  haptic
                  accessibilityLabel={`Focus on ${habit.name}`}
                  contentStyle={[styles.focusChip, { backgroundColor: colors.accentSoft }]}
                >
                  <FocusIcon size={12} color={colors.accent} strokeWidth={2.2} />
                  <Text style={[styles.focusChipText, { color: colors.accent }]}>Focus</Text>
                </SpringPressable>
              )}
              {!isScheduledToday && (
                <Text style={[styles.offDayTag, { color: colors.textSubtle }]}>Rest day</Text>
              )}
              <View style={{ flex: 1 }} />
              {onEdit && (
                <SpringPressable
                  onPress={onEdit}
                  haptic
                  accessibilityLabel={`Edit ${habit.name}`}
                  contentStyle={[styles.iconActionBtn, { backgroundColor: colors.surfaceMuted }]}
                >
                  <EditIcon size={13} color={colors.textMuted} />
                </SpringPressable>
              )}
              {onDelete && (
                <SpringPressable
                  onPress={onDelete}
                  haptic
                  accessibilityLabel={`Delete ${habit.name}`}
                  contentStyle={[styles.iconActionBtn, { backgroundColor: colors.dangerSoft }]}
                >
                  <TrashIcon size={13} color={colors.rose} />
                </SpringPressable>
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
    borderRadius: CARD_RADIUS,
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
    paddingHorizontal: CARD_PADDING,
    paddingVertical: CARD_PADDING + 2,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
    paddingRight: Spacing.sm,
  },
  iconTile: {
    width: 44,
    height: 44,
    borderRadius: ICON_RADIUS,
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
    letterSpacing: -0.25,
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
    paddingVertical: 2.5,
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
    width: 34,
    height: 34,
    borderRadius: Radii.pill,
    borderWidth: 1.75,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  checkLayer: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: CARD_PADDING,
    paddingVertical: 8,
    borderTopWidth: StyleSheet.hairlineWidth,
    gap: 8,
  },
  focusChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 10,
    paddingVertical: 4.5,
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
