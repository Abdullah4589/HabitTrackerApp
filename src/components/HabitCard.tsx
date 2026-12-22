import React, { useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { Habit, HabitLog } from '../types';
import { Colors, Radii, Spacing } from '../theme';
import ParticleBurst from './ParticleBurst';
import { playChime } from '../sound';

interface Props {
  habit: Habit;
  log?: HabitLog;
  streak: number;
  onLog: () => 'incremented' | 'completed' | 'already_done';
  onUnlog: () => void;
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
  onLog,
  onUnlog,
  onEdit,
  onLongPress,
  onDelete,
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const glow = useRef(new Animated.Value(0)).current;
  const [burst, setBurst] = useState(false);

  const completedCount = log?.completedCount ?? 0;
  const isComplete = completedCount >= habit.targetCount;
  const ratio = habit.targetCount > 0 ? Math.min(1, completedCount / habit.targetCount) : 0;
  const reminderLabel = formatReminder(habit.reminderHour, habit.reminderMinute);

  const triggerReward = () => {
    setBurst(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playChime();

    Animated.sequence([
      Animated.spring(scale, { toValue: 1.04, useNativeDriver: true, tension: 200, friction: 6 }),
      Animated.spring(scale, { toValue: 1, useNativeDriver: true, tension: 140, friction: 7 }),
    ]).start();

    Animated.sequence([
      Animated.timing(glow, { toValue: 1, duration: 180, useNativeDriver: false }),
      Animated.timing(glow, { toValue: 0, duration: 550, useNativeDriver: false }),
    ]).start();
  };

  const handlePress = () => {
    Animated.sequence([
      Animated.timing(scale, { toValue: 0.97, duration: 60, useNativeDriver: true }),
      Animated.timing(scale, { toValue: 1, duration: 120, useNativeDriver: true }),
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
    outputRange: [isComplete ? habit.color + '66' : Colors.border, habit.color],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Animated.View style={[styles.card, { borderColor }]}>
        <ParticleBurst trigger={burst} onDone={() => setBurst(false)} />

        {/* Subtle colored left rail */}
        <View style={[styles.rail, { backgroundColor: isComplete ? habit.color : habit.color + '55' }]} />

        <View style={styles.inner}>
          <TouchableOpacity
            activeOpacity={0.85}
            onPress={handlePress}
            onLongPress={onLongPress ?? onEdit}
            style={styles.mainContent}
          >
            <View style={styles.left}>
              <View style={[styles.iconBg, { backgroundColor: habit.color + '20' }]}>
                <Text style={styles.icon}>{habit.icon}</Text>
              </View>
              <View style={styles.info}>
                <Text style={[styles.name, isComplete && styles.nameDone]} numberOfLines={1}>
                  {habit.name}
                </Text>
                <View style={styles.metaRow}>
                  <Text style={styles.streak}>
                    🔥 {streak}d
                  </Text>
                  {reminderLabel && (
                    <Text style={styles.reminder}>⏰ {reminderLabel}</Text>
                  )}
                  {habit.type === 'volume' && (
                    <Text style={[styles.typeBadge, { color: habit.color }]}>
                      {completedCount}/{habit.targetCount}
                    </Text>
                  )}
                </View>
                {habit.type === 'volume' && (
                  <View style={styles.miniBarBg}>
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

            {habit.type === 'daily' ? (
              <View
                style={[
                  styles.checkbox,
                  isComplete && { backgroundColor: habit.color, borderColor: habit.color },
                ]}
              >
                {isComplete && <Text style={styles.check}>✓</Text>}
              </View>
            ) : (
              <View style={styles.volumeContainer}>
                {!isComplete ? (
                  <View
                    style={[
                      styles.plusBtn,
                      { backgroundColor: habit.color + '22', borderColor: habit.color + '66' },
                    ]}
                  >
                    <Text style={[styles.plusText, { color: habit.color }]}>+</Text>
                  </View>
                ) : (
                  <View style={[styles.checkSmall, { backgroundColor: habit.color }]}>
                    <Text style={styles.check}>✓</Text>
                  </View>
                )}
              </View>
            )}
          </TouchableOpacity>

          {(onEdit || onDelete) && (
            <View style={styles.actions}>
              {onEdit && (
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={onEdit}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  activeOpacity={0.7}
                  accessibilityLabel={`Edit ${habit.name}`}
                >
                  <Text style={styles.actionIcon}>✏️</Text>
                </TouchableOpacity>
              )}
              {onDelete && (
                <TouchableOpacity
                  style={styles.actionBtn}
                  onPress={onDelete}
                  hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
                  activeOpacity={0.7}
                  accessibilityLabel={`Delete ${habit.name}`}
                >
                  <Text style={styles.actionIcon}>🗑</Text>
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
    backgroundColor: Colors.card,
    borderRadius: Radii.md,
    marginBottom: 10,
    borderWidth: 1,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  rail: {
    width: 3,
  },
  inner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingLeft: 12,
    paddingRight: 8,
  },
  mainContent: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
    paddingRight: Spacing.sm,
  },
  iconBg: {
    width: 44,
    height: 44,
    borderRadius: Radii.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 22,
  },
  info: {
    flex: 1,
    gap: 3,
  },
  name: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
    letterSpacing: -0.1,
  },
  nameDone: {
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  streak: {
    fontSize: 11,
    fontWeight: '600',
    color: Colors.textMuted,
  },
  reminder: {
    fontSize: 11,
    color: Colors.textSubtle,
  },
  typeBadge: {
    fontSize: 11,
    fontWeight: '700',
  },
  miniBarBg: {
    height: 4,
    borderRadius: Radii.pill,
    backgroundColor: Colors.border,
    overflow: 'hidden',
    marginTop: 2,
  },
  miniBarFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  checkbox: {
    width: 30,
    height: 30,
    borderRadius: Radii.sm,
    borderWidth: 2,
    borderColor: Colors.borderStrong,
    alignItems: 'center',
    justifyContent: 'center',
  },
  check: {
    color: Colors.white,
    fontSize: 14,
    fontWeight: '800',
  },
  volumeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  plusBtn: {
    width: 32,
    height: 32,
    borderRadius: Radii.sm,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusText: {
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 22,
  },
  checkSmall: {
    width: 30,
    height: 30,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    marginLeft: 6,
    gap: 2,
  },
  actionBtn: {
    paddingHorizontal: 6,
    paddingVertical: 6,
    borderRadius: Radii.xs,
    justifyContent: 'center',
    alignItems: 'center',
  },
  actionIcon: {
    fontSize: 14,
    opacity: 0.65,
  },
});
