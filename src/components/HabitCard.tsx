import React, { useRef, useState } from 'react';
import {
  Animated,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { HABIT_CATEGORIES, Habit, HabitCategory, HabitLog } from '../types';
import { Colors, Radii, Shadows, Spacing } from '../theme';
import ParticleBurst from './ParticleBurst';
import { playChime } from '../sound';

interface Props {
  habit: Habit;
  log?: HabitLog;
  streak: number;
  category?: HabitCategory;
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
  onLog,
  onUnlog,
  onFocus,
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
  const catMeta = category ? HABIT_CATEGORIES.find(c => c.key === category) : undefined;

  const triggerReward = () => {
    setBurst(true);
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
    playChime();

    Animated.sequence([
      Animated.spring(scale, { toValue: 1.035, useNativeDriver: true, tension: 200, friction: 6 }),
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
    outputRange: [isComplete ? habit.color + '88' : habit.color + '30', habit.color],
  });

  return (
    <Animated.View style={{ transform: [{ scale }] }}>
      <Animated.View
        style={[
          styles.card,
          {
            borderColor,
            backgroundColor: isComplete ? habit.color + '14' : Colors.card,
          },
        ]}
      >
        <ParticleBurst trigger={burst} onDone={() => setBurst(false)} />

        <TouchableOpacity
          activeOpacity={0.85}
          onPress={handlePress}
          onLongPress={onLongPress ?? onEdit}
          style={styles.mainContent}
        >
          <View style={styles.left}>
            <View
              style={[
                styles.iconBg,
                {
                  backgroundColor: isComplete ? habit.color : habit.color + '20',
                },
              ]}
            >
              <Text style={styles.icon}>{habit.icon}</Text>
            </View>
            <View style={styles.info}>
              <Text style={[styles.name, isComplete && styles.nameDone]} numberOfLines={1}>
                {habit.name}
              </Text>
              <View style={styles.metaRow}>
                <View style={styles.metaPill}>
                  <Text style={styles.streak}>🔥 {streak}d</Text>
                </View>
                {catMeta && (
                  <View style={[styles.metaPill, { backgroundColor: catMeta.color + '18' }]}>
                    <Text style={[styles.catText, { color: catMeta.color }]}>
                      {catMeta.emoji} {catMeta.label}
                    </Text>
                  </View>
                )}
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
                <View style={[styles.miniBarBg, { backgroundColor: habit.color + '22' }]}>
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
                { borderColor: isComplete ? habit.color : habit.color + '66' },
                isComplete && { backgroundColor: habit.color },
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
                    { backgroundColor: habit.color + '20', borderColor: habit.color },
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

        {(onFocus || onEdit || onDelete) && (
          <View style={styles.actionBar}>
            {onFocus && (
              <TouchableOpacity
                style={[styles.chipAction, { backgroundColor: Colors.purpleSoft }]}
                onPress={onFocus}
                activeOpacity={0.75}
                accessibilityLabel={`Focus on ${habit.name}`}
              >
                <Text style={[styles.chipActionText, { color: Colors.purple }]}>⏱ Focus</Text>
              </TouchableOpacity>
            )}
            <View style={{ flex: 1 }} />
            {onEdit && (
              <TouchableOpacity
                style={styles.iconActionBtn}
                onPress={onEdit}
                activeOpacity={0.75}
                accessibilityLabel={`Edit ${habit.name}`}
              >
                <Text style={styles.actionIcon}>✏️</Text>
              </TouchableOpacity>
            )}
            {onDelete && (
              <TouchableOpacity
                style={styles.iconActionBtn}
                onPress={onDelete}
                activeOpacity={0.75}
                accessibilityLabel={`Delete ${habit.name}`}
              >
                <Text style={styles.actionIcon}>🗑</Text>
              </TouchableOpacity>
            )}
          </View>
        )}
      </Animated.View>
    </Animated.View>
  );
}

export default React.memo(HabitCard);

const styles = StyleSheet.create({
  card: {
    borderRadius: Radii.lg,
    marginBottom: 12,
    borderWidth: 1.5,
    overflow: 'hidden',
    ...Shadows.card,
  },
  mainContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 14,
    paddingTop: 14,
    paddingBottom: 10,
  },
  left: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: 12,
    paddingRight: Spacing.sm,
  },
  iconBg: {
    width: 48,
    height: 48,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  icon: {
    fontSize: 24,
  },
  info: {
    flex: 1,
    gap: 5,
  },
  name: {
    fontSize: 16,
    fontWeight: '800',
    color: Colors.textPrimary,
    letterSpacing: -0.2,
  },
  nameDone: {
    color: Colors.textMuted,
    textDecorationLine: 'line-through',
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 6,
  },
  metaPill: {
    backgroundColor: Colors.surfaceMuted,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: Radii.pill,
  },
  streak: {
    fontSize: 11,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  catText: {
    fontSize: 11,
    fontWeight: '700',
  },
  reminder: {
    fontSize: 11,
    color: Colors.textMuted,
    fontWeight: '600',
  },
  typeBadge: {
    fontSize: 11,
    fontWeight: '800',
  },
  miniBarBg: {
    height: 6,
    borderRadius: Radii.pill,
    overflow: 'hidden',
    marginTop: 2,
  },
  miniBarFill: {
    height: '100%',
    borderRadius: Radii.pill,
  },
  checkbox: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.white,
  },
  check: {
    color: Colors.white,
    fontSize: 16,
    fontWeight: '900',
  },
  volumeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  plusBtn: {
    width: 34,
    height: 34,
    borderRadius: 12,
    borderWidth: 2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  plusText: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 22,
  },
  checkSmall: {
    width: 34,
    height: 34,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingBottom: 10,
    paddingTop: 2,
    gap: 6,
  },
  chipAction: {
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: Radii.pill,
  },
  chipActionText: {
    fontSize: 11,
    fontWeight: '800',
  },
  iconActionBtn: {
    paddingHorizontal: 7,
    paddingVertical: 4,
    borderRadius: Radii.xs,
    backgroundColor: Colors.surfaceMuted,
  },
  actionIcon: {
    fontSize: 12,
  },
});
