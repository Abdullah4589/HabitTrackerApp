import React, { useEffect, useRef } from 'react';
import {
  Animated,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Radii } from '../theme';
import { useTheme } from '../useTheme';

const FIREWORKS = ['✦', '★', '◆', '●', '▲', '✦', '★', '◆', '●', '▲', '✦', '★'];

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
  const fadeAnim = useRef(new Animated.Value(0)).current;
  const scaleAnim = useRef(new Animated.Value(0.82)).current;
  const particles = useRef(
    FIREWORKS.map((_, i) => ({
      x: new Animated.Value(0),
      y: new Animated.Value(0),
      opacity: new Animated.Value(0),
      scale: new Animated.Value(0),
      delay: i * 65,
    })),
  ).current;

  useEffect(() => {
    if (!visible) return;
    fadeAnim.setValue(0);
    scaleAnim.setValue(0.82);

    Animated.parallel([
      Animated.timing(fadeAnim, { toValue: 1, duration: 240, useNativeDriver: true }),
      Animated.spring(scaleAnim, { toValue: 1, tension: 85, friction: 8, useNativeDriver: true }),
    ]).start();

    const burstAnims = particles.map((p, i) => {
      const angle = (i / particles.length) * 2 * Math.PI;
      const r = 115 + Math.random() * 75;
      p.x.setValue(0);
      p.y.setValue(0);
      p.opacity.setValue(0);
      p.scale.setValue(0);
      return Animated.sequence([
        Animated.delay(p.delay),
        Animated.parallel([
          Animated.timing(p.opacity, { toValue: 1, duration: 100, useNativeDriver: true }),
          Animated.timing(p.scale, { toValue: 1.3, duration: 360, useNativeDriver: true }),
          Animated.timing(p.x, { toValue: Math.cos(angle) * r, duration: 760, useNativeDriver: true }),
          Animated.timing(p.y, { toValue: Math.sin(angle) * r - 50, duration: 760, useNativeDriver: true }),
          Animated.sequence([
            Animated.delay(460),
            Animated.timing(p.opacity, { toValue: 0, duration: 280, useNativeDriver: true }),
          ]),
        ]),
      ]);
    });
    Animated.loop(Animated.parallel(burstAnims), { iterations: 2 }).start();
  }, [visible]);

  if (!visible) return null;

  const particleColors = [colors.accent, colors.purple, colors.sky, colors.mint, colors.amber];

  return (
    <Modal transparent animationType="none" visible={visible} onRequestClose={onDismiss}>
      <Animated.View style={[styles.backdrop, { backgroundColor: colors.overlay, opacity: fadeAnim }]}>
        <View style={styles.particleContainer} pointerEvents="none">
          {particles.map((p, i) => (
            <Animated.Text
              key={i}
              style={[
                styles.firework,
                {
                  color: particleColors[i % particleColors.length],
                  transform: [{ translateX: p.x }, { translateY: p.y }, { scale: p.scale }],
                  opacity: p.opacity,
                },
              ]}
            >
              {FIREWORKS[i % FIREWORKS.length]}
            </Animated.Text>
          ))}
        </View>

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
          <View style={[styles.badgeCircle, { backgroundColor: colors.accentSoft, borderColor: colors.accent }]}>
            <Text style={[styles.badgeMark, { color: colors.accent }]}>✦</Text>
          </View>
          <Text style={[styles.title, { color: colors.textPrimary }]}>{title}</Text>
          <Text style={[styles.subtitle, { color: colors.textMuted }]}>{subtitle}</Text>
          <TouchableOpacity
            style={[styles.button, { backgroundColor: colors.accent }]}
            onPress={onDismiss}
            activeOpacity={0.85}
          >
            <Text style={[styles.buttonText, { color: colors.textOnAccent }]}>{buttonLabel}</Text>
          </TouchableOpacity>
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
  firework: {
    position: 'absolute',
    fontSize: 22,
    fontWeight: '900',
  },
  card: {
    borderRadius: Radii.xl,
    padding: 30,
    alignItems: 'center',
    width: '84%',
    maxWidth: 360,
    borderWidth: 1,
  },
  badgeCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  badgeMark: {
    fontSize: 30,
    fontWeight: '900',
  },
  title: {
    fontSize: 24,
    fontWeight: '900',
    textAlign: 'center',
    letterSpacing: -0.5,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    textAlign: 'center',
    marginBottom: 26,
    lineHeight: 21,
  },
  button: {
    borderRadius: Radii.pill,
    paddingVertical: 14,
    paddingHorizontal: 36,
    width: '100%',
    alignItems: 'center',
  },
  buttonText: {
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: 0.2,
  },
});
