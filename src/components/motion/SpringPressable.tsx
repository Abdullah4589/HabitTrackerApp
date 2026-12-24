import React, { useRef } from 'react';
import {
  Animated,
  GestureResponderEvent,
  Pressable,
  PressableProps,
  StyleProp,
  ViewStyle,
} from 'react-native';
import * as Haptics from 'expo-haptics';
import { springTo, useReducedMotion } from '../../motion';

interface Props extends Omit<PressableProps, 'style'> {
  style?: StyleProp<ViewStyle>;
  contentStyle?: StyleProp<ViewStyle>;
  /** Target scale when pressed (default 0.965) */
  pressScale?: number;
  /** Optional light haptic on press */
  haptic?: boolean;
  children: React.ReactNode;
}

/**
 * Tactile physics-driven Pressable using D3 Motion Pro springs:
 * - Press in: `follow` (900, 50) for zero-lag physical response
 * - Release: `settle` (280, 22) for a crisp single subtle settle
 */
export default function SpringPressable({
  style,
  contentStyle,
  pressScale = 0.965,
  haptic = false,
  disabled,
  onPressIn,
  onPressOut,
  onPress,
  children,
  ...rest
}: Props) {
  const scale = useRef(new Animated.Value(1)).current;
  const reducedMotion = useReducedMotion();

  const handlePressIn = (e: GestureResponderEvent) => {
    if (!disabled) {
      springTo(scale, pressScale, 'follow', {
        useNativeDriver: true,
        reducedMotion,
      }).start();
    }
    onPressIn?.(e);
  };

  const handlePressOut = (e: GestureResponderEvent) => {
    springTo(scale, 1, 'settle', {
      useNativeDriver: true,
      reducedMotion,
    }).start();
    onPressOut?.(e);
  };

  const handlePress = (e: GestureResponderEvent) => {
    if (haptic && !disabled) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    }
    onPress?.(e);
  };

  return (
    <Pressable
      disabled={disabled}
      onPressIn={handlePressIn}
      onPressOut={handlePressOut}
      onPress={handlePress}
      style={style}
      {...rest}
    >
      <Animated.View
        style={[
          contentStyle,
          { transform: [{ scale }] },
        ]}
      >
        {children}
      </Animated.View>
    </Pressable>
  );
}
