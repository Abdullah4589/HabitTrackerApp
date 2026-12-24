import React, { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';
import { useTheme } from '../useTheme';
import { springTo, useReducedMotion } from '../motion';

// Deterministic radial distances (no Math.random()) for crisp, repeatable physics
const PARTICLE_SPECS = [
  { angle: 0, dist: 54, size: 6 },
  { angle: 30, dist: 72, size: 4 },
  { angle: 60, dist: 58, size: 5 },
  { angle: 90, dist: 68, size: 6 },
  { angle: 120, dist: 52, size: 4 },
  { angle: 150, dist: 74, size: 5 },
  { angle: 180, dist: 56, size: 6 },
  { angle: 210, dist: 70, size: 4 },
  { angle: 240, dist: 60, size: 5 },
  { angle: 270, dist: 66, size: 6 },
  { angle: 300, dist: 54, size: 4 },
  { angle: 330, dist: 72, size: 5 },
];

interface Props {
  trigger: boolean;
  color?: string;
  onDone?: () => void;
}

export default function ParticleBurst({ trigger, color, onDone }: Props) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const dotColor = color ?? colors.accent;

  const progress = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!trigger) return;

    if (reducedMotion) {
      onDone?.();
      return;
    }

    progress.setValue(0);
    springTo(progress, 1, 'settle', {
      useNativeDriver: true,
      reducedMotion: false,
    }).start(() => onDone?.());
  }, [trigger, progress, reducedMotion, onDone]);

  if (!trigger || reducedMotion) return null;

  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      {PARTICLE_SPECS.map((spec, i) => {
        const rad = (spec.angle * Math.PI) / 180;
        const tx = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, Math.cos(rad) * spec.dist],
        });
        const ty = progress.interpolate({
          inputRange: [0, 1],
          outputRange: [0, Math.sin(rad) * spec.dist - 8],
        });
        const scale = progress.interpolate({
          inputRange: [0, 0.25, 1],
          outputRange: [0.2, 1.15, 0.3],
        });
        const opacity = progress.interpolate({
          inputRange: [0, 0.15, 0.72, 1],
          outputRange: [0, 1, 0.85, 0],
        });

        return (
          <Animated.View
            key={i}
            style={[
              styles.dot,
              {
                width: spec.size,
                height: spec.size,
                borderRadius: spec.size / 2,
                backgroundColor: i % 3 === 0 ? colors.accent : dotColor,
                opacity,
                transform: [{ translateX: tx }, { translateY: ty }, { scale }],
              },
            ]}
          />
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  dot: {
    position: 'absolute',
    right: 28,
    top: '42%',
  },
});
