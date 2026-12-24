import { useEffect, useState } from 'react';
import { AccessibilityInfo, Animated, Platform } from 'react-native';

/**
 * D3 Motion Pro — Spring Physics Presets
 * Never use linear or generic ease for physical UI.
 */
export const MotionSprings = {
  /** Pointer-tracking / press-down elements: immediate, zero overshoot, no lag */
  follow: { stiffness: 900, damping: 50, mass: 1 },
  /** Releasing a press/drag, landing on a value: 1 subtle overshoot */
  settle: { stiffness: 280, damping: 22, mass: 1 },
  /** Large panels, sheets, progress bars, layout shifts */
  soft: { stiffness: 260, damping: 24, mass: 1 },
  /** Stretchy / rubber-band pills and docks (leading edge) */
  lead: { stiffness: 620, damping: 36, mass: 1 },
  /** Stretchy / rubber-band pills and docks (trailing edge) */
  trail: { stiffness: 190, damping: 19, mass: 1 },
  /** Icon, checkmark, or badge pop on selection */
  pop: { stiffness: 520, damping: 16, mass: 1 },
} as const;

export type SpringPresetName = keyof typeof MotionSprings;

/**
 * Helper to build an Animated.spring with a D3 Motion Pro preset,
 * gracefully degrading to an instant/short transition when reduced motion is active.
 */
export function springTo(
  value: Animated.Value,
  toValue: number,
  preset: SpringPresetName = 'settle',
  options?: { useNativeDriver?: boolean; reducedMotion?: boolean },
): Animated.CompositeAnimation {
  const useNativeDriver = options?.useNativeDriver ?? true;
  if (options?.reducedMotion) {
    return Animated.timing(value, {
      toValue,
      duration: 80,
      useNativeDriver,
    });
  }
  const cfg = MotionSprings[preset];
  return Animated.spring(value, {
    toValue,
    stiffness: cfg.stiffness,
    damping: cfg.damping,
    mass: cfg.mass,
    useNativeDriver,
  });
}

/**
 * Respects OS & browser prefers-reduced-motion settings.
 */
export function useReducedMotion(): boolean {
  const [reduced, setReduced] = useState(false);

  useEffect(() => {
    let mounted = true;

    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.matchMedia) {
      const mq = window.matchMedia('(prefers-reduced-motion: reduce)');
      setReduced(mq.matches);
      const handler = (e: MediaQueryListEvent) => {
        if (mounted) setReduced(e.matches);
      };
      mq.addEventListener?.('change', handler);
      return () => {
        mounted = false;
        mq.removeEventListener?.('change', handler);
      };
    }

    AccessibilityInfo.isReduceMotionEnabled()
      .then(enabled => {
        if (mounted) setReduced(enabled);
      })
      .catch(() => {});

    const sub = AccessibilityInfo.addEventListener?.('reduceMotionChanged', enabled => {
      if (mounted) setReduced(enabled);
    });

    return () => {
      mounted = false;
      sub?.remove?.();
    };
  }, []);

  return reduced;
}
