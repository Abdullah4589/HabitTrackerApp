import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { concentricRadius, Radii, Shadows, ThemeMode } from '../theme';
import { useTheme } from '../useTheme';
import { springTo, useReducedMotion } from '../motion';
import { DeviceIcon, MoonIcon, SunIcon } from './Icons';

interface Props {
  compact?: boolean;
}

const OPTIONS: { key: ThemeMode; label: string }[] = [
  { key: 'light', label: 'Light' },
  { key: 'dark', label: 'Dark' },
  { key: 'system', label: 'Device' },
];

const TRACK_PADDING = 4;
const TRACK_RADIUS = Radii.md; // 14
const THUMB_RADIUS = concentricRadius(TRACK_RADIUS, TRACK_PADDING); // 10

/**
 * D3 Motion Pro — Stretchy Sliding Segmented Theme Switcher
 * Uses `lead` (620, 36) + `trail` (190, 19) dual-edge springs for the sliding thumb.
 */
export default function ThemeSwitcher({ compact = false }: Props) {
  const { colors, mode, setThemeMode } = useTheme();
  const reducedMotion = useReducedMotion();

  const activeIndex = Math.max(0, OPTIONS.findIndex(o => o.key === mode));
  const [innerWidth, setInnerWidth] = useState(0);
  const segWidth = innerWidth > 0 ? innerWidth / OPTIONS.length : 0;

  const leftEdge = useRef(new Animated.Value(0)).current;
  const rightEdge = useRef(new Animated.Value(0)).current;
  const prevIdxRef = useRef(activeIndex);
  const initRef = useRef(false);

  useEffect(() => {
    if (segWidth <= 0) return;
    const targetLeft = activeIndex * segWidth;
    const targetRight = targetLeft + segWidth;

    if (!initRef.current) {
      leftEdge.setValue(targetLeft);
      rightEdge.setValue(targetRight);
      initRef.current = true;
      prevIdxRef.current = activeIndex;
      return;
    }

    const movingRight = activeIndex > prevIdxRef.current;
    prevIdxRef.current = activeIndex;

    Animated.parallel([
      springTo(leftEdge, targetLeft, movingRight ? 'trail' : 'lead', {
        useNativeDriver: false,
        reducedMotion,
      }),
      springTo(rightEdge, targetRight, movingRight ? 'lead' : 'trail', {
        useNativeDriver: false,
        reducedMotion,
      }),
    ]).start();
  }, [activeIndex, segWidth, leftEdge, rightEdge, reducedMotion]);

  const handleTrackLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== innerWidth) {
      setInnerWidth(w);
      if (!initRef.current) {
        const sw = w / OPTIONS.length;
        leftEdge.setValue(activeIndex * sw);
        rightEdge.setValue((activeIndex + 1) * sw);
        initRef.current = true;
      }
    }
  };

  const handleSelect = (next: ThemeMode) => {
    setThemeMode(next);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
  };

  const thumbWidth = Animated.subtract(rightEdge, leftEdge);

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
      <View style={styles.innerTrack} onLayout={handleTrackLayout}>
        {segWidth > 0 && (
          <Animated.View
            pointerEvents="none"
            style={[
              styles.slidingThumb,
              compact && styles.slidingThumbCompact,
              {
                backgroundColor: colors.card,
                borderColor: colors.borderStrong,
                left: leftEdge,
                width: thumbWidth,
              },
            ]}
          />
        )}

        {OPTIONS.map(opt => {
          const active = mode === opt.key;
          const iconColor = active ? colors.textPrimary : colors.textMuted;
          const iconSize = 15;

          return (
            <Pressable
              key={opt.key}
              style={[
                styles.optionBase,
                compact ? styles.optionCompact : styles.optionFull,
              ]}
              onPress={() => handleSelect(opt.key)}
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
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: {
    padding: TRACK_PADDING,
    borderRadius: TRACK_RADIUS,
    borderWidth: 1,
  },
  trackCompact: {
    padding: 3,
    borderRadius: Radii.sm,
    flexShrink: 0,
  },
  innerTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
  },
  slidingThumb: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: THUMB_RADIUS,
    borderWidth: 1,
    ...Shadows.card,
  },
  slidingThumbCompact: {
    borderRadius: Radii.xs + 1,
  },
  optionBase: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  optionFull: {
    flex: 1,
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: 10,
  },
  optionCompact: {
    flexShrink: 0,
    width: 32,
    height: 30,
  },
  label: {
    fontSize: 13,
    fontWeight: '500',
  },
  labelActive: {
    fontWeight: '600',
  },
});
