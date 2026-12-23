import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useRouter, useLocalSearchParams } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { useStore } from '../src/store';
import { HabitColors, Radii, Spacing } from '../src/theme';
import { useTheme } from '../src/useTheme';
import {
  HABIT_CATEGORIES,
  HABIT_TEMPLATES,
  HabitCategory,
  HabitSchedule,
  HabitTemplate,
  MAX_HABITS,
  TIME_OF_DAY_OPTIONS,
  TimeOfDay,
} from '../src/types';
import {
  ALL_DAYS,
  DAY_LETTERS,
  WEEKDAYS,
  WEEKENDS,
  formatScheduleLabel,
  normalizeSchedule,
} from '../src/schedules';
import { requestNotificationPermissions, scheduleHabitReminders } from '../src/notifications';

const ICONS = [
  '🏃', '💧', '📖', '🧘', '💪', '🥗', '😴', '🚴', '✍️', '🎯',
  '🧠', '🎨', '🎵', '🌿', '☀️', '🏊', '🧹', '💊', '📵', '🙏',
  '🚶', '🍎', '💻', '💸', '🔋',
];

function formatHour(h: number): string {
  const period = h >= 12 ? 'PM' : 'AM';
  const display = h === 0 ? 12 : h > 12 ? h - 12 : h;
  return `${display} ${period}`;
}

export default function HabitModal() {
  const router = useRouter();
  const { colors } = useTheme();
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const {
    addHabit,
    editHabit,
    habits,
    habitCategories,
    habitRoutines,
    habitSchedules,
    setHabitCategory,
    setHabitRoutine,
    setHabitSchedule,
  } = useStore();

  const existing = editId ? habits.find(h => h.id === editId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? '🏃');
  const [color, setColor] = useState(existing?.color ?? HabitColors[0]);
  const [category, setCategory] = useState<HabitCategory>(
    existing ? (habitCategories[existing.id] ?? 'wellness') : 'wellness',
  );
  const [routine, setRoutine] = useState<TimeOfDay>(
    existing ? (habitRoutines[existing.id] ?? 'anytime') : 'morning',
  );
  const [schedule, setSchedule] = useState<HabitSchedule>(
    existing ? normalizeSchedule(habitSchedules[existing.id]) : ALL_DAYS,
  );
  const [type, setType] = useState<'daily' | 'volume'>(existing?.type ?? 'daily');
  const [targetCount, setTargetCount] = useState(existing?.targetCount ?? 3);
  const [reminderEnabled, setReminderEnabled] = useState(existing?.reminderHour !== undefined);
  const [reminderHour, setReminderHour] = useState(existing?.reminderHour ?? 9);
  const [reminderMinute, setReminderMinute] = useState(existing?.reminderMinute ?? 0);

  const applyTemplate = (tpl: HabitTemplate) => {
    setName(tpl.name);
    setIcon(tpl.icon);
    setColor(tpl.color);
    setCategory(tpl.category);
    setRoutine(tpl.routine);
    setType(tpl.type);
    setTargetCount(tpl.targetCount);
    setSchedule(tpl.schedule);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const toggleDay = (dayIdx: number) => {
    setSchedule(prev => {
      if (prev.includes(dayIdx)) {
        if (prev.length === 1) return prev; // Keep at least 1 scheduled day
        return prev.filter(d => d !== dayIdx);
      }
      return [...prev, dayIdx].sort((a, b) => a - b);
    });
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const handleSave = async () => {
    if (!name.trim()) return;
    if (!existing && habits.length >= MAX_HABITS) return;

    const data = {
      name: name.trim(),
      icon,
      color,
      type,
      targetCount: type === 'daily' ? 1 : targetCount,
      reminderHour: reminderEnabled ? reminderHour : undefined,
      reminderMinute: reminderEnabled ? reminderMinute : undefined,
    };

    if (existing) {
      editHabit(existing.id, data);
      setHabitCategory(existing.id, category);
      setHabitRoutine(existing.id, routine);
      setHabitSchedule(existing.id, schedule);
    } else {
      const beforeIds = new Set(useStore.getState().habits.map(h => h.id));
      addHabit(data);
      const created = useStore.getState().habits.find(h => !beforeIds.has(h.id));
      if (created) {
        setHabitCategory(created.id, category);
        setHabitRoutine(created.id, routine);
        setHabitSchedule(created.id, schedule);
      }
    }

    try {
      const granted = await requestNotificationPermissions();
      if (granted) {
        const updatedHabits = existing
          ? habits.map(h => (h.id === existing.id ? { ...h, ...data } : h))
          : [...habits, { id: 'new', createdAt: new Date().toISOString(), ...data }];
        await scheduleHabitReminders(updatedHabits);
      }
    } catch {
      /* notifications optional */
    }

    router.back();
  };

  const scheduleSummary = formatScheduleLabel(schedule);
  const canSave = Boolean(name.trim()) && (Boolean(existing) || habits.length < MAX_HABITS);

  return (
    <SafeAreaView style={[styles.safe, { backgroundColor: colors.bg }]}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={[styles.handle, { backgroundColor: colors.borderStrong }]} />

        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.titleRow}>
            <View>
              <Text style={[styles.kicker, { color: colors.textMuted }]}>
                {existing ? 'UPDATE ROUTINE' : 'NEW ROUTINE'}
              </Text>
              <Text style={[styles.title, { color: colors.textPrimary }]}>
                {existing ? 'Edit Habit' : 'Create Habit'}
              </Text>
            </View>
            <TouchableOpacity
              onPress={() => router.back()}
              style={[styles.cancelPill, { backgroundColor: colors.surfaceMuted }]}
            >
              <Text style={[styles.cancelText, { color: colors.textSecondary }]}>Close</Text>
            </TouchableOpacity>
          </View>

          {/* One-Tap Habit Templates (create mode only) */}
          {!existing && (
            <View style={styles.block}>
              <Text style={[styles.label, { color: colors.textMuted }]}>QUICK TEMPLATES</Text>
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.templateRow}
              >
                {HABIT_TEMPLATES.map(tpl => {
                  const selected = name === tpl.name;
                  return (
                    <TouchableOpacity
                      key={tpl.id}
                      style={[
                        styles.templateCard,
                        {
                          backgroundColor: selected ? tpl.color + '20' : colors.card,
                          borderColor: selected ? tpl.color : colors.border,
                        },
                      ]}
                      onPress={() => applyTemplate(tpl)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.templateIcon}>{tpl.icon}</Text>
                      <Text style={[styles.templateName, { color: colors.textPrimary }]} numberOfLines={1}>
                        {tpl.name}
                      </Text>
                      <Text style={[styles.templateMeta, { color: colors.textMuted }]}>
                        {tpl.routine} · {formatScheduleLabel(tpl.schedule)}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </ScrollView>
            </View>
          )}

          {/* Name */}
          <View style={styles.block}>
            <Text style={[styles.label, { color: colors.textMuted }]}>HABIT NAME</Text>
            <TextInput
              style={[
                styles.input,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                  color: colors.textPrimary,
                },
              ]}
              placeholder="e.g. Morning Deep Work"
              placeholderTextColor={colors.textSubtle}
              value={name}
              onChangeText={setName}
            />
          </View>

          {/* Time of Day Routine */}
          <View style={styles.block}>
            <Text style={[styles.label, { color: colors.textMuted }]}>TIME OF DAY</Text>
            <View style={styles.routineGrid}>
              {TIME_OF_DAY_OPTIONS.map(opt => {
                const active = routine === opt.key;
                return (
                  <TouchableOpacity
                    key={opt.key}
                    style={[
                      styles.routineChip,
                      {
                        backgroundColor: active ? colors.accent : colors.card,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                    onPress={() => setRoutine(opt.key)}
                    activeOpacity={0.8}
                  >
                    <Text
                      style={[
                        styles.routineChipTitle,
                        { color: active ? colors.textOnAccent : colors.textPrimary },
                      ]}
                    >
                      {opt.label}
                    </Text>
                    <Text
                      style={[
                        styles.routineChipSub,
                        { color: active ? colors.textOnAccent + 'CC' : colors.textMuted },
                      ]}
                    >
                      {opt.subtitle}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Flexible Weekday Schedule */}
          <View style={styles.block}>
            <View style={styles.labelRow}>
              <Text style={[styles.label, { color: colors.textMuted }]}>SCHEDULE</Text>
              <Text style={[styles.scheduleSummary, { color: colors.accent }]}>{scheduleSummary}</Text>
            </View>

            <View style={styles.presetRow}>
              {[
                { label: 'Every day', days: ALL_DAYS },
                { label: 'Weekdays', days: WEEKDAYS },
                { label: 'Weekends', days: WEEKENDS },
              ].map(p => {
                const active =
                  schedule.length === p.days.length &&
                  p.days.every((d, i) => schedule[i] === d);
                return (
                  <TouchableOpacity
                    key={p.label}
                    style={[
                      styles.presetPill,
                      {
                        backgroundColor: active ? colors.accentSoft : colors.card,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                    onPress={() => setSchedule(p.days)}
                  >
                    <Text
                      style={[
                        styles.presetPillText,
                        { color: active ? colors.accent : colors.textSecondary },
                      ]}
                    >
                      {p.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.dayRow}>
              {DAY_LETTERS.map((letter, idx) => {
                const active = schedule.includes(idx);
                return (
                  <TouchableOpacity
                    key={idx}
                    style={[
                      styles.dayBubble,
                      {
                        backgroundColor: active ? colors.accent : colors.card,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                    onPress={() => toggleDay(idx)}
                  >
                    <Text
                      style={[
                        styles.dayBubbleText,
                        { color: active ? colors.textOnAccent : colors.textMuted },
                      ]}
                    >
                      {letter}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Category */}
          <View style={styles.block}>
            <Text style={[styles.label, { color: colors.textMuted }]}>CATEGORY</Text>
            <View style={styles.catGrid}>
              {HABIT_CATEGORIES.map(c => {
                const active = category === c.key;
                return (
                  <TouchableOpacity
                    key={c.key}
                    style={[
                      styles.catChip,
                      {
                        backgroundColor: active ? c.color + '22' : colors.card,
                        borderColor: active ? c.color : colors.border,
                      },
                    ]}
                    onPress={() => setCategory(c.key)}
                  >
                    <View style={[styles.catDot, { backgroundColor: c.color }]} />
                    <Text
                      style={[
                        styles.catLabel,
                        { color: active ? c.color : colors.textSecondary },
                      ]}
                    >
                      {c.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Goal Type */}
          <View style={styles.block}>
            <Text style={[styles.label, { color: colors.textMuted }]}>TRACKING TYPE</Text>
            <View style={styles.typeRow}>
              {(['daily', 'volume'] as const).map(t => {
                const active = type === t;
                return (
                  <TouchableOpacity
                    key={t}
                    style={[
                      styles.typeBtn,
                      {
                        backgroundColor: active ? colors.cardElevated : colors.card,
                        borderColor: active ? colors.accent : colors.border,
                      },
                    ]}
                    onPress={() => setType(t)}
                  >
                    <Text style={[styles.typeTitle, { color: active ? colors.accent : colors.textPrimary }]}>
                      {t === 'daily' ? 'Check-off' : 'Count Target'}
                    </Text>
                    <Text style={[styles.typeSub, { color: colors.textMuted }]}>
                      {t === 'daily' ? 'Once per day' : 'Multiple reps/day'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            {type === 'volume' && (
              <View style={[styles.stepperCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
                <Text style={[styles.stepperLabel, { color: colors.textSecondary }]}>Daily target</Text>
                <View style={styles.stepperControls}>
                  <TouchableOpacity
                    style={[styles.stepBtn, { backgroundColor: colors.surfaceMuted }]}
                    onPress={() => setTargetCount(c => Math.max(2, c - 1))}
                  >
                    <Text style={[styles.stepBtnText, { color: colors.textPrimary }]}>−</Text>
                  </TouchableOpacity>
                  <Text style={[styles.stepValue, { color: colors.accent }]}>{targetCount}</Text>
                  <TouchableOpacity
                    style={[styles.stepBtn, { backgroundColor: colors.surfaceMuted }]}
                    onPress={() => setTargetCount(c => Math.min(20, c + 1))}
                  >
                    <Text style={[styles.stepBtnText, { color: colors.textPrimary }]}>+</Text>
                  </TouchableOpacity>
                </View>
              </View>
            )}
          </View>

          {/* Icon & Accent Color */}
          <View style={styles.block}>
            <Text style={[styles.label, { color: colors.textMuted }]}>ICON & ACCENT</Text>
            <View style={styles.colorRow}>
              {HabitColors.map(c => {
                const active = color === c;
                return (
                  <TouchableOpacity
                    key={c}
                    style={[
                      styles.colorSwatch,
                      { backgroundColor: c },
                      active && { borderWidth: 3, borderColor: colors.textPrimary },
                    ]}
                    onPress={() => setColor(c)}
                  />
                );
              })}
            </View>

            <View style={styles.iconGrid}>
              {ICONS.map(em => {
                const active = icon === em;
                return (
                  <TouchableOpacity
                    key={em}
                    style={[
                      styles.iconCell,
                      {
                        backgroundColor: active ? color + '28' : colors.card,
                        borderColor: active ? color : colors.border,
                      },
                    ]}
                    onPress={() => setIcon(em)}
                  >
                    <Text style={styles.iconEmoji}>{em}</Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Reminder */}
          <View style={[styles.reminderCard, { backgroundColor: colors.card, borderColor: colors.border }]}>
            <View style={styles.reminderHeader}>
              <View>
                <Text style={[styles.reminderTitle, { color: colors.textPrimary }]}>Daily Reminder</Text>
                <Text style={[styles.reminderSub, { color: colors.textMuted }]}>
                  {reminderEnabled
                    ? `${formatHour(reminderHour)}:${String(reminderMinute).padStart(2, '0')}`
                    : 'Off'}
                </Text>
              </View>
              <Switch
                value={reminderEnabled}
                onValueChange={setReminderEnabled}
                trackColor={{ false: colors.surfaceMuted, true: colors.accent }}
                thumbColor={colors.white}
              />
            </View>

            {reminderEnabled && (
              <View style={styles.timeAdjustRow}>
                <TouchableOpacity
                  style={[styles.timeBtn, { backgroundColor: colors.surfaceMuted }]}
                  onPress={() => setReminderHour(h => (h + 23) % 24)}
                >
                  <Text style={[styles.timeBtnText, { color: colors.textPrimary }]}>−1 hr</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.timeBtn, { backgroundColor: colors.surfaceMuted }]}
                  onPress={() => setReminderHour(h => (h + 1) % 24)}
                >
                  <Text style={[styles.timeBtnText, { color: colors.textPrimary }]}>+1 hr</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.timeBtn, { backgroundColor: colors.surfaceMuted }]}
                  onPress={() => setReminderMinute(m => (m + 15) % 60)}
                >
                  <Text style={[styles.timeBtnText, { color: colors.textPrimary }]}>+15m</Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[
              styles.saveBtn,
              { backgroundColor: canSave ? colors.accent : colors.surfaceMuted },
            ]}
            onPress={handleSave}
            disabled={!canSave}
            activeOpacity={0.85}
          >
            <Text
              style={[
                styles.saveBtnText,
                { color: canSave ? colors.textOnAccent : colors.textSubtle },
              ]}
            >
              {existing ? 'Save Changes' : 'Create Habit'}
            </Text>
          </TouchableOpacity>

          <View style={{ height: 40 }} />
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
  },
  handle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    alignSelf: 'center',
    marginTop: 10,
    marginBottom: 8,
  },
  container: {
    paddingHorizontal: Spacing.md,
    paddingTop: 4,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: Spacing.md,
  },
  kicker: {
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 1,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    letterSpacing: -0.6,
  },
  cancelPill: {
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: Radii.pill,
  },
  cancelText: {
    fontSize: 13,
    fontWeight: '700',
  },
  block: {
    marginBottom: 18,
  },
  labelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 0.9,
    marginBottom: 8,
  },
  scheduleSummary: {
    fontSize: 12,
    fontWeight: '800',
    marginBottom: 8,
  },
  templateRow: {
    gap: 10,
    paddingRight: 8,
  },
  templateCard: {
    width: 142,
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 12,
    gap: 4,
  },
  templateIcon: {
    fontSize: 20,
    marginBottom: 2,
  },
  templateName: {
    fontSize: 13,
    fontWeight: '800',
  },
  templateMeta: {
    fontSize: 10.5,
    fontWeight: '600',
    textTransform: 'capitalize',
  },
  input: {
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 13,
    fontSize: 15,
    fontWeight: '700',
  },
  routineGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  routineChip: {
    width: '48.5%',
    borderRadius: Radii.md,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 11,
  },
  routineChipTitle: {
    fontSize: 13.5,
    fontWeight: '800',
  },
  routineChipSub: {
    fontSize: 11,
    fontWeight: '600',
    marginTop: 2,
  },
  presetRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 10,
  },
  presetPill: {
    flex: 1,
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingVertical: 8,
    alignItems: 'center',
  },
  presetPillText: {
    fontSize: 12,
    fontWeight: '800',
  },
  dayRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 6,
  },
  dayBubble: {
    flex: 1,
    height: 40,
    borderRadius: Radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayBubbleText: {
    fontSize: 13,
    fontWeight: '900',
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: Radii.pill,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  catDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
  },
  catLabel: {
    fontSize: 12,
    fontWeight: '800',
  },
  typeRow: {
    flexDirection: 'row',
    gap: 10,
  },
  typeBtn: {
    flex: 1,
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 13,
  },
  typeTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  typeSub: {
    fontSize: 11.5,
    marginTop: 2,
  },
  stepperCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderRadius: Radii.md,
    borderWidth: 1,
    padding: 12,
    marginTop: 10,
  },
  stepperLabel: {
    fontSize: 13,
    fontWeight: '700',
  },
  stepperControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
  },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: Radii.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: {
    fontSize: 18,
    fontWeight: '800',
  },
  stepValue: {
    fontSize: 18,
    fontWeight: '900',
    minWidth: 26,
    textAlign: 'center',
  },
  colorRow: {
    flexDirection: 'row',
    gap: 12,
    marginBottom: 12,
  },
  colorSwatch: {
    width: 32,
    height: 32,
    borderRadius: 16,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconCell: {
    width: 46,
    height: 46,
    borderRadius: Radii.sm,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconEmoji: {
    fontSize: 21,
  },
  reminderCard: {
    borderRadius: Radii.lg,
    borderWidth: 1,
    padding: 14,
    marginBottom: 20,
  },
  reminderHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  reminderTitle: {
    fontSize: 14,
    fontWeight: '800',
  },
  reminderSub: {
    fontSize: 12,
    marginTop: 2,
  },
  timeAdjustRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 12,
  },
  timeBtn: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: Radii.sm,
    alignItems: 'center',
  },
  timeBtnText: {
    fontSize: 12,
    fontWeight: '800',
  },
  saveBtn: {
    borderRadius: Radii.pill,
    paddingVertical: 15,
    alignItems: 'center',
  },
  saveBtnText: {
    fontSize: 15,
    fontWeight: '900',
    letterSpacing: 0.2,
  },
});
