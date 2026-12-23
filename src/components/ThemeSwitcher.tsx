import React from 'react';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import * as Haptics from 'expo-haptics';
import { Radii, Shadows, ThemeMode } from '../theme';
import { useTheme } from '../useTheme';
import { DeviceIcon, MoonIcon, SunIcon } from './Icons';

interface Props {
  compact?: boolean;
}

const OPTIONS: { key: ThemeMode; label: string }[] = [
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
  { key: 'system', label: 'Device' },
];

export default function ThemeSwitcher({ compact = false }: Props) {
  const { colors, mode, setThemeMode } = useTheme();

  const handleSelect = (next: ThemeMode) => {
    setThemeMode(next);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  return (
    <View
      style={[
        styles.track,
        compact && styles.trackCompact,
        { backgroundColor: colors.surfaceMuted, borderColor: colors.border },
      ]}
      accessibilityRole="radiogroup"
      accessibilityLabel="Theme preference"
    >
      {OPTIONS.map(opt => {
        const active = mode === opt.key;
        const iconColor = active ? colors.textPrimary : colors.textMuted;
        const iconSize = compact ? 15 : 15;

        return (
          <TouchableOpacity
            key={opt.key}
            style={[
              styles.optionBase,
              compact ? styles.optionCompact : styles.optionFull,
              active && [
                styles.optionActive,
                { backgroundColor: colors.card, borderColor: colors.border },
              ],
            ]}
            onPress={() => handleSelect(opt.key)}
            activeOpacity={0.75}
            accessibilityRole="radio"
            accessibilityState={{ checked: active, selected: active }}
            accessibilityLabel={`${opt.label} theme`}
          >
            {opt.key === 'light' && <SunIcon size={iconSize} color={iconColor} />}
            {opt.key === 'dark' && <MoonIcon size={iconSize} color={iconColor} />}
            {opt.key === 'system' && <DeviceIcon size={iconSize} color={iconColor} />}
            {!compact && (
              <Text
                numberOfLines={1}
                style={[
                  styles.label,
                  { color: active ? colors.textPrimary : colors.textMuted },
                  active && styles.labelActive,
                ]}
              >
                {opt.label}
              </Text>
            )}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: 4,
    borderRadius: Radii.md,
    borderWidth: 1,
    gap: 4,
  },
  trackCompact: {
    padding: 3,
    borderRadius: Radii.sm,
    gap: 2,
    flexShrink: 0,
  },
  optionBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'transparent',
  },
  optionFull: {
    flex: 1,
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
    borderRadius: Radii.sm,
  },
  optionCompact: {
    flexShrink: 0,
    width: 32,
    height: 30,
    borderRadius: Radii.xs + 2,
  },
  optionActive: {
    ...Shadows.card,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
  labelCompact: {
    fontSize: 11.5,
  },
  labelActive: {
    fontWeight: '600',
  },
});
