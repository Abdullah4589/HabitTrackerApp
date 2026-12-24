import React, { useEffect, useRef, useState } from 'react';
import {
  Animated,
  LayoutChangeEvent,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as Haptics from 'expo-haptics';
import { concentricRadius, Radii, Shadows } from '../../theme';
import { useTheme } from '../../useTheme';
import { springTo, useReducedMotion } from '../../motion';

interface TabRoute {
  key: string;
  name: string;
  params?: object;
}

interface TabDescriptor {
  options: {
    title?: string;
    tabBarLabel?: unknown;
    tabBarAccessibilityLabel?: string;
    tabBarIcon?: (props: { focused: boolean; color: string; size: number }) => React.ReactNode;
  };
}

export interface StretchyDockProps {
  state: {
    index: number;
    routes: TabRoute[];
  };
  descriptors: Record<string, TabDescriptor>;
  emitter?: {
    emit: (options: {
      type: 'tabPress' | 'tabLongPress';
      target?: string;
      canPreventDefault?: boolean;
    }) => unknown;
  };
  navigateToTab?: (routeKey: string) => void;
  navigation?: {
    emit: (event: {
      type: 'tabPress' | 'tabLongPress';
      target?: string;
      canPreventDefault?: boolean;
    }) => { defaultPrevented?: boolean };
    navigate: (name: string, params?: object) => void;
  };
  insets?: { top: number; bottom: number; left: number; right: number };
}

const DOCK_PADDING = 6;
const DOCK_RADIUS = Radii.dock; // 28
const PILL_RADIUS = concentricRadius(DOCK_RADIUS, DOCK_PADDING); // 22

/**
 * D3 Motion Pro — Stretchy Floating Dock
 * Uses `lead` (620, 36) + `trail` (190, 19) dual-edge springs so the active pill
 * stretches smoothly in the direction of travel and settles with rubber-band physics.
 */
export default function StretchyDock({
  state,
  descriptors,
  emitter,
  navigateToTab,
  navigation,
  insets: propInsets,
}: StretchyDockProps) {
  const { colors, isDark } = useTheme();
  const safeInsets = useSafeAreaInsets();
  const insets = propInsets ?? safeInsets;
  const reducedMotion = useReducedMotion();

  const [trackWidth, setTrackWidth] = useState(0);
  const count = state.routes.length;
  const tabWidth = count > 0 ? trackWidth / count : 0;

  // Dual-edge springs: leftEdge & rightEdge drive a stretchy rubber-band pill
  const leftEdge = useRef(new Animated.Value(0)).current;
  const rightEdge = useRef(new Animated.Value(0)).current;
  const prevIndexRef = useRef(state.index);
  const initializedRef = useRef(false);

  // Per-tab icon pop springs
  const popAnims = useRef(state.routes.map(() => new Animated.Value(1))).current;

  useEffect(() => {
    if (tabWidth <= 0) return;
    const targetLeft = state.index * tabWidth;
    const targetRight = targetLeft + tabWidth;

    if (!initializedRef.current) {
      leftEdge.setValue(targetLeft);
      rightEdge.setValue(targetRight);
      initializedRef.current = true;
      prevIndexRef.current = state.index;
      return;
    }

    const movingRight = state.index > prevIndexRef.current;
    prevIndexRef.current = state.index;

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

    // Pop the newly focused tab icon
    const activePop = popAnims[state.index];
    if (activePop && !reducedMotion) {
      activePop.setValue(0.84);
      springTo(activePop, 1, 'pop', {
        useNativeDriver: true,
        reducedMotion,
      }).start();
    }
  }, [state.index, tabWidth, leftEdge, rightEdge, popAnims, reducedMotion]);

  const handleLayout = (e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    if (w > 0 && w !== trackWidth) {
      setTrackWidth(w);
      if (!initializedRef.current) {
        const tw = w / count;
        leftEdge.setValue(state.index * tw);
        rightEdge.setValue((state.index + 1) * tw);
        initializedRef.current = true;
      }
    }
  };

  const pillWidth = Animated.subtract(rightEdge, leftEdge);
  const bottomInset = Math.max(insets.bottom, Platform.OS === 'ios' ? 14 : 10);

  return (
    <View
      pointerEvents="box-none"
      style={[
        styles.outerWrap,
        {
          paddingBottom: bottomInset,
        },
      ]}
    >
      <View
        style={[
          styles.dockShell,
          {
            backgroundColor: colors.dockBg,
            borderColor: isDark ? colors.borderStrong : colors.border,
          },
        ]}
      >
        <View style={styles.track} onLayout={handleLayout}>
          {tabWidth > 0 && (
            <Animated.View
              pointerEvents="none"
              style={[
                styles.stretchyPill,
                {
                  backgroundColor: colors.accentSoft,
                  borderColor: colors.accent + (isDark ? '38' : '24'),
                  left: leftEdge,
                  width: pillWidth,
                },
              ]}
            />
          )}

          {state.routes.map((route, index) => {
            const { options } = descriptors[route.key];
            const label =
              typeof options.tabBarLabel === 'string'
                ? options.tabBarLabel
                : options.title ?? route.name;
            const focused = state.index === index;

            const onPress = () => {
              const event = emitter
                ? emitter.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  })
                : navigation?.emit({
                    type: 'tabPress',
                    target: route.key,
                    canPreventDefault: true,
                  });
              const prevented =
                typeof event === 'object' &&
                event !== null &&
                'defaultPrevented' in event &&
                Boolean((event as { defaultPrevented?: boolean }).defaultPrevented);
              if (!focused && !prevented) {
                Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                if (navigateToTab) {
                  navigateToTab(route.key);
                } else {
                  navigation?.navigate(route.name, route.params);
                }
              }
            };

            const onLongPress = () => {
              if (emitter) {
                emitter.emit({
                  type: 'tabLongPress',
                  target: route.key,
                });
              } else {
                navigation?.emit({
                  type: 'tabLongPress',
                  target: route.key,
                });
              }
            };

            const tint = focused ? colors.accent : colors.textMuted;

            return (
              <Pressable
                key={route.key}
                accessibilityRole="tab"
                accessibilityState={focused ? { selected: true } : {}}
                accessibilityLabel={options.tabBarAccessibilityLabel ?? label}
                onPress={onPress}
                onLongPress={onLongPress}
                style={styles.tabBtn}
              >
                <Animated.View
                  style={[
                    styles.tabInner,
                    { transform: [{ scale: popAnims[index] ?? 1 }] },
                  ]}
                >
                  {options.tabBarIcon?.({
                    focused,
                    color: tint,
                    size: 19,
                  })}
                  <Text
                    style={[
                      styles.label,
                      {
                        color: tint,
                        fontWeight: focused ? '700' : '500',
                      },
                    ]}
                    numberOfLines={1}
                  >
                    {label}
                  </Text>
                </Animated.View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  outerWrap: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingTop: 6,
  },
  dockShell: {
    width: '100%',
    maxWidth: 460,
    borderRadius: DOCK_RADIUS,
    padding: DOCK_PADDING,
    borderWidth: 1,
    ...Shadows.dock,
  },
  track: {
    flexDirection: 'row',
    alignItems: 'center',
    position: 'relative',
    height: 54,
  },
  stretchyPill: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    borderRadius: PILL_RADIUS,
    borderWidth: 1,
  },
  tabBtn: {
    flex: 1,
    height: '100%',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  tabInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  label: {
    fontSize: 10.5,
    letterSpacing: 0.1,
  },
});
