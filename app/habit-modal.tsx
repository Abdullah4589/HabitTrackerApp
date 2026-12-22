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
import { useStore } from '../src/store';
import { Colors, HabitColors, Radii, Spacing } from '../src/theme';
import { HABIT_CATEGORIES, HabitCategory } from '../src/types';
import { requestNotificationPermissions, scheduleHabitReminders } from '../src/notifications';
import * as Haptics from 'expo-haptics';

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
  const { editId } = useLocalSearchParams<{ editId?: string }>();
  const { addHabit, editHabit, habits, habitCategories, setHabitCategory } = useStore();

  const existing = editId ? habits.find(h => h.id === editId) : undefined;

  const [name, setName] = useState(existing?.name ?? '');
  const [icon, setIcon] = useState(existing?.icon ?? '🏃');
  const [color, setColor] = useState(existing?.color ?? HabitColors[0]);
  const [category, setCategory] = useState<HabitCategory>(
    existing ? (habitCategories[existing.id] ?? 'wellness') : 'wellness',
  );
  const [type, setType] = useState<'daily' | 'volume'>(existing?.type ?? 'daily');
  const [targetCount, setTargetCount] = useState(existing?.targetCount ?? 3);
  const [reminderEnabled, setReminderEnabled] = useState(existing?.reminderHour !== undefined);
  const [reminderHour, setReminderHour] = useState(existing?.reminderHour ?? 9);
  const [reminderMinute, setReminderMinute] = useState(existing?.reminderMinute ?? 0);
  const [reminderConfirmed, setReminderConfirmed] = useState(existing?.reminderHour !== undefined);

  const handleSave = async () => {
    if (!name.trim()) return;
    if (!existing && habits.length >= 5) return;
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
    } else {
      const beforeIds = new Set(useStore.getState().habits.map(h => h.id));
      addHabit(data);
      const created = useStore.getState().habits.find(h => !beforeIds.has(h.id));
      if (created) setHabitCategory(created.id, category);
    }

    try {
      const granted = await requestNotificationPermissions();
      if (granted) {
        const updatedHabits = existing
          ? habits.map(h => (h.id === existing.id ? { ...h, ...data } : h))
          : [...habits, { id: 'new', createdAt: new Date().toISOString(), ...data }];
        await scheduleHabitReminders(updatedHabits);
      }
    } catch { /* notifications optional */ }

    router.back();
  };

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <View style={styles.handle} />

        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.titleRow}>
            <Text style={styles.title}>{existing ? 'Edit Habit ✏️' : 'New Habit 🌱'}</Text>
            <TouchableOpacity onPress={() => router.back()}>
              <Text style={styles.cancelText}>Cancel</Text>
            </TouchableOpacity>
          </View>

          <Text style={styles.label}>Name</Text>
          <TextInput
            style={styles.input}
            placeholder="e.g. Morning Stretch"
            placeholderTextColor={Colors.textSubtle}
            value={name}
            onChangeText={setName}
            autoFocus
          />

          <Text style={styles.label}>Category</Text>
          <View style={styles.catGrid}>
            {HABIT_CATEGORIES.map(c => {
              const active = category === c.key;
              return (
                <TouchableOpacity
                  key={c.key}
                  onPress={() => setCategory(c.key)}
                  style={[
                    styles.catChip,
                    active && { backgroundColor: c.color, borderColor: c.color },
                  ]}
                >
                  <Text style={[styles.catChipText, active && styles.catChipTextActive]}>
                    {c.emoji} {c.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          <Text style={styles.label}>Icon</Text>
          <View style={styles.iconGrid}>
            {ICONS.map(ic => (
              <TouchableOpacity
                key={ic}
                onPress={() => setIcon(ic)}
                style={[styles.iconCell, icon === ic && { backgroundColor: color + '28', borderColor: color }]}
              >
                <Text style={styles.iconEmoji}>{ic}</Text>
              </TouchableOpacity>
            ))}
          </View>

          <Text style={styles.label}>Color</Text>
          <View style={styles.colorRow}>
            {HabitColors.map(c => (
              <TouchableOpacity
                key={c}
                onPress={() => setColor(c)}
                style={[styles.colorSwatch, { backgroundColor: c }, color === c && styles.colorSwatchSelected]}
              />
            ))}
          </View>

          <Text style={styles.label}>Type</Text>
          <View style={styles.typeToggle}>
            {(['daily', 'volume'] as const).map(t => (
              <TouchableOpacity
                key={t}
                onPress={() => setType(t)}
                style={[styles.typeBtn, type === t && { backgroundColor: color }]}
              >
                <Text style={[styles.typeBtnText, type === t ? styles.typeBtnTextActive : styles.typeBtnTextInactive]}>
                  {t === 'daily' ? 'Once per day' : 'Volume (count)'}
                </Text>
              </TouchableOpacity>
            ))}
          </View>

          {type === 'volume' && (
            <View style={styles.counterRow}>
              <Text style={styles.counterLabel}>Daily target</Text>
              <View style={styles.counter}>
                <TouchableOpacity
                  style={styles.counterBtn}
                  onPress={() => setTargetCount(c => Math.max(2, c - 1))}
                >
                  <Text style={styles.counterBtnText}>−</Text>
                </TouchableOpacity>
                <Text style={styles.counterValue}>{targetCount}</Text>
                <TouchableOpacity
                  style={styles.counterBtn}
                  onPress={() => setTargetCount(c => Math.min(20, c + 1))}
                >
                  <Text style={styles.counterBtnText}>+</Text>
                </TouchableOpacity>
              </View>
            </View>
          )}

          <Text style={styles.label}>Daily Reminder</Text>
          <View style={styles.reminderCard}>
            <View style={styles.reminderToggleRow}>
              <Text style={styles.reminderToggleLabel}>Enable reminder</Text>
              <Switch
                value={reminderEnabled}
                onValueChange={val => {
                  setReminderEnabled(val);
                  if (!val) setReminderConfirmed(false);
                }}
                trackColor={{ false: Colors.border, true: color }}
                thumbColor="#FFFFFF"
              />
            </View>

            {reminderEnabled && (
              <View style={styles.timePickerSection}>
                <View style={styles.timePicker}>
                  <View style={styles.timeUnit}>
                    <TouchableOpacity
                      style={styles.timeBtn}
                      onPress={() => {
                        setReminderHour(h => (h + 1) % 24);
                        setReminderConfirmed(false);
                      }}
                    >
                      <Text style={styles.timeBtnText}>▲</Text>
                    </TouchableOpacity>
                    <Text style={styles.timeValue}>{formatHour(reminderHour)}</Text>
                    <TouchableOpacity
                      style={styles.timeBtn}
                      onPress={() => {
                        setReminderHour(h => (h + 23) % 24);
                        setReminderConfirmed(false);
                      }}
                    >
                      <Text style={styles.timeBtnText}>▼</Text>
                    </TouchableOpacity>
                  </View>

                  <Text style={styles.timeColon}>:</Text>

                  <View style={styles.timeUnit}>
                    <TouchableOpacity
                      style={styles.timeBtn}
                      onPress={() => {
                        setReminderMinute(m => (m + 5) % 60);
                        setReminderConfirmed(false);
                      }}
                    >
                      <Text style={styles.timeBtnText}>▲</Text>
                    </TouchableOpacity>
                    <Text style={styles.timeValue}>{String(reminderMinute).padStart(2, '0')}</Text>
                    <TouchableOpacity
                      style={styles.timeBtn}
                      onPress={() => {
                        setReminderMinute(m => (m - 5 + 60) % 60);
                        setReminderConfirmed(false);
                      }}
                    >
                      <Text style={styles.timeBtnText}>▼</Text>
                    </TouchableOpacity>
                  </View>
                </View>

                <TouchableOpacity
                  style={[
                    styles.confirmBtn,
                    {
                      backgroundColor: reminderConfirmed ? Colors.mintSoft : color,
                      borderColor: reminderConfirmed ? Colors.mint : color,
                    },
                  ]}
                  onPress={() => {
                    setReminderConfirmed(true);
                    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
                  }}
                >
                  <Text
                    style={[
                      styles.confirmBtnText,
                      { color: reminderConfirmed ? Colors.mint : Colors.white },
                    ]}
                  >
                    {reminderConfirmed ? '✓ Reminder Time Confirmed' : 'Confirm Reminder Time'}
                  </Text>
                </TouchableOpacity>
              </View>
            )}
          </View>

          <TouchableOpacity
            style={[styles.saveBtn, { backgroundColor: color }, !name.trim() && { opacity: 0.4 }]}
            onPress={handleSave}
            activeOpacity={0.85}
            disabled={!name.trim()}
          >
            <Text style={styles.saveBtnText}>
              {existing ? 'Save Changes ✨' : 'Add Habit 🚀'}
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
    backgroundColor: Colors.bg,
  },
  handle: {
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: Colors.borderStrong,
    alignSelf: 'center',
    marginTop: 12,
    marginBottom: 8,
  },
  container: {
    padding: Spacing.md,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: Spacing.sm,
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    color: Colors.textPrimary,
  },
  cancelText: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textMuted,
  },
  label: {
    fontSize: 11,
    fontWeight: '800',
    color: Colors.textSubtle,
    letterSpacing: 0.8,
    marginBottom: 8,
    marginTop: Spacing.md,
    textTransform: 'uppercase',
  },
  input: {
    backgroundColor: Colors.card,
    borderRadius: Radii.md,
    borderWidth: 1.5,
    borderColor: Colors.border,
    color: Colors.textPrimary,
    fontSize: 16,
    fontWeight: '600',
    paddingHorizontal: Spacing.md,
    paddingVertical: 14,
  },
  catGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  catChip: {
    backgroundColor: Colors.card,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: Colors.border,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  catChipText: {
    fontSize: 12,
    fontWeight: '700',
    color: Colors.textSecondary,
  },
  catChipTextActive: {
    color: Colors.white,
  },
  iconGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  iconCell: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.card,
  },
  iconEmoji: {
    fontSize: 22,
  },
  colorRow: {
    flexDirection: 'row',
    gap: 12,
  },
  colorSwatch: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  colorSwatchSelected: {
    borderWidth: 3.5,
    borderColor: Colors.textPrimary,
  },
  typeToggle: {
    flexDirection: 'row',
    backgroundColor: Colors.card,
    borderRadius: Radii.pill,
    borderWidth: 1.5,
    borderColor: Colors.border,
    overflow: 'hidden',
    padding: 3,
  },
  typeBtn: {
    flex: 1,
    paddingVertical: 11,
    borderRadius: Radii.pill,
    alignItems: 'center',
  },
  typeBtnText: {
    fontSize: 13,
    fontWeight: '800',
  },
  typeBtnTextActive: {
    color: '#FFFFFF',
  },
  typeBtnTextInactive: {
    color: Colors.textSecondary,
  },
  counterRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: 12,
  },
  counterLabel: {
    fontSize: 15,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  counter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 16,
  },
  counterBtn: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: Colors.card,
    borderWidth: 1.5,
    borderColor: Colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  counterBtnText: {
    fontSize: 20,
    color: Colors.textPrimary,
    fontWeight: '800',
  },
  counterValue: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textPrimary,
    minWidth: 32,
    textAlign: 'center',
  },
  reminderCard: {
    backgroundColor: Colors.card,
    borderRadius: Radii.lg,
    borderWidth: 1.5,
    borderColor: Colors.border,
    overflow: 'hidden',
  },
  reminderToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: Spacing.md,
  },
  reminderToggleLabel: {
    fontSize: 15,
    color: Colors.textPrimary,
    fontWeight: '700',
  },
  timePickerSection: {
    borderTopWidth: 1,
    borderTopColor: Colors.border,
    paddingHorizontal: Spacing.md,
    paddingBottom: Spacing.md,
    paddingTop: Spacing.sm,
    alignItems: 'center',
  },
  timePicker: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    marginBottom: Spacing.md,
  },
  confirmBtn: {
    width: '100%',
    paddingVertical: 12,
    borderRadius: Radii.pill,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1.5,
  },
  confirmBtnText: {
    fontSize: 14,
    fontWeight: '800',
  },
  timeUnit: {
    alignItems: 'center',
    gap: 6,
  },
  timeBtn: {
    width: 44,
    height: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: Colors.surfaceMuted,
    borderRadius: 10,
  },
  timeBtnText: {
    color: Colors.textPrimary,
    fontSize: 12,
    fontWeight: '800',
  },
  timeValue: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textPrimary,
    minWidth: 68,
    textAlign: 'center',
  },
  timeColon: {
    fontSize: 22,
    fontWeight: '900',
    color: Colors.textPrimary,
    paddingTop: 4,
  },
  saveBtn: {
    borderRadius: Radii.pill,
    paddingVertical: 16,
    alignItems: 'center',
    marginTop: 28,
  },
  saveBtnText: {
    fontSize: 16,
    fontWeight: '900',
    color: '#FFFFFF',
  },
});
