import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { concentricRadius, Radii, Shadows, Typography } from '../theme';
import { useTheme } from '../useTheme';
import { springTo, useReducedMotion } from '../motion';
import SpringPressable from './motion/SpringPressable';

const SPARK_COUNT = 12;
const MODAL_RADIUS = Radii.xl; // 24
const MODAL_PADDING = 28;

interface Props {
  visible: boolean;
  title: string;
  subtitle: string;
  buttonLabel?: string;
  onDismiss: () => void;
}

export default function CelebrationOverlay({
  visible,
  title,
  subtitle,
  buttonLabel = 'Continue',
  onDismiss,
}: Props) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();

  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.86)).current;
  const sparkAnim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (!visible) return;
    fadeAnim.setValue(0);
    scaleAnim.setValue(reducedMotion ? 1 : 0.86);
    sparkAnim.setValue(0);

    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 200, useNativeDriver: true }),
      springTo(scaleAnim, 1, 'pop', { useNativeDriver: true, reducedMotion }),
      springTo(sparkAnim, 1, 'soft', { useNativeDriver: true, reducedMotion }),
    ]).start();
  }, [visible, fadeAnim, scaleAnim, sparkAnim, reducedMotion]);

  if (!visible) return null;

  const sparkColors = [colors.accent, colors.accentBright, colors.mint, colors.sky];

  return (
    <Modal transparent animationType="none" visible={visible} onRequestClose={onDismiss}>
      <Animated.View style={[styles.backdrop, { backgroundColor: colors.overlay, opacity: fadeAnim }]}>
        {!reducedMotion && (
          <View style={styles.particleContainer} pointerEvents="none">
            {Array.from({ length: SPARK_COUNT }).map((_, i) => {
              const angle = (i / SPARK_COUNT) * 2 * Math.PI;
              const radius = i % 2 === 0 ? 150 : 120;
              const tx = sparkAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, Math.cos(angle) * radius],
              });
              const ty = sparkAnim.interpolate({
                inputRange: [0, 1],
                outputRange: [0, Math.sin(angle) * radius - 24],
              });
              const op = sparkAnim.interpolate({
                inputRange: [0, 0.25, 0.8, 1],
                outputRange: [0, 1, 0.6, 0],
              });

              return (
                <Animated.View
                  key={i}
                  style={[
                    styles.spark,
                    {
                      backgroundColor: sparkColors[i % sparkColors.length],
                      opacity: op,
                      transform: [{ translateX: tx }, { translateY: ty }],
                    },
                  ]}
                />
              );
            })}
          </View>
        )}

        <Animated.View
          style={[
            styles.card,
            {
              backgroundColor: colors.card,
              borderColor: colors.borderStrong,
              transform: [{ scale: scaleAnim }],
            },
          ]}
        >
          <View style={[styles.badgeCircle, { backgroundColor: colors.accentSoft, borderColor: colors.accent + '66' }]}>
            <Text style={[styles.badgeMark, { color: colors.accent }]}>✦</Text>
          </View>
          <Text style={[styles.title, Typography.display, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>{subtitle}</Text>
          <SpringPressable
            onPress={onDismiss}
            haptic
            style={{ width: '100%' }}
            contentStyle={[styles.button, { backgroundColor: colors.accent }]}
          >
            <Text style={[styles.buttonText, { color: colors.textOnAccent }]}>{buttonLabel}</Text>
          </SpringPressable>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  particleContainer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  spark: {
    position: 'absolute',
    width: 8,
    height: 8,
    borderRadius: 4,
  },
  card: {
    borderRadius: MODAL_RADIUS,
    padding: MODAL_PADDING,
    alignItems: 'center',
    width: '86%',
    maxWidth: 360,
    borderWidth: 1,
    ...Shadows.dock,
  },
  badgeCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  badgeMark: {
    fontSize: 28,
    fontWeight: '800',
  },
  title: {
    fontSize: 23,
    textAlign: 'center',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 24,
    lineHeight: 21,
  },
  button: {
    borderRadius: concentricRadius(MODAL_RADIUS, 10),
    paddingVertical: 14,
    paddingHorizontal: 32,
    width: '100%',
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '700',
    letterSpacing: -0.1,
  },
});
