import React, { useEffect, useRef } from 'react';
import { Animated, StyleProp, StyleSheet, Text, TextStyle, View } from 'react-native';
import { springTo, useReducedMotion } from '../../motion';
import { Typography } from '../../theme';

interface Props {
  value: number | string;
  prefix?: string;
  suffix?: string;
  style?: StyleProp<TextStyle>;
  /** Approximate line height for the rolling slot (defaults to fontSize * 1.25) */
  lineHeight?: number;
}

/**
 * Rolling numeric counter with `tabular-nums` so ticking numbers cause zero layout shift.
 * Crossfades and slides with the D3 Motion Pro `settle` spring (280, 22).
 */
export default function OdometerText({
  value,
  prefix = '',
  suffix = '',
  style,
  lineHeight,
}: Props) {
  const reducedMotion = useReducedMotion();
  const formatted = `${prefix}${value}${suffix}`;
  const prevRef = useRef(formatted);
  const prevNumRef = useRef<number | null>(typeof value === 'number' ? value : null);
  const anim = useRef(new Animated.Value(1)).current;
  const dirRef = useRef<1 | -1>(1);

  const flatStyle = StyleSheet.flatten(style) ?? {};
  const fontSize = typeof flatStyle.fontSize === 'number' ? flatStyle.fontSize : 16;
  const slotHeight = lineHeight ?? Math.ceil(fontSize * 1.25);

  useEffect(() => {
    if (prevRef.current === formatted) return;

    if (typeof value === 'number' && prevNumRef.current !== null) {
      dirRef.current = value >= prevNumRef.current ? 1 : -1;
    } else {
      dirRef.current = 1;
    }

    const oldVal = prevRef.current;
    prevRef.current = formatted;
    prevNumRef.current = typeof value === 'number' ? value : null;

    if (reducedMotion || oldVal === formatted) {
      anim.setValue(1);
      return;
    }

    anim.setValue(0);
    springTo(anim, 1, 'settle', {
      useNativeDriver: true,
      reducedMotion,
    }).start();
  }, [formatted, value, anim, reducedMotion]);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [dirRef.current * (slotHeight * 0.42), 0],
  });

  const opacity = anim.interpolate({
    inputRange: [0, 0.35, 1],
    outputRange: [0.35, 0.9, 1],
  });

  return (
    <View style={[styles.mask, { height: slotHeight }]}>
      <Animated.Text
        style={[
          Typography.tabularNums,
          style,
          {
            lineHeight: slotHeight,
            opacity,
            transform: [{ translateY }],
          },
        ]}
        numberOfLines={1}
      >
        {formatted}
      </Animated.Text>
    </View>
  );
}

const styles = StyleSheet.create({
  mask: {
    overflow: 'hidden',
    justifyContent: 'center',
  },
});
