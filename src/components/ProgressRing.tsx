import React, { useEffect, useRef } from 'react';
import { Animated, View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Colors } from '../theme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface Props {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  labelSize?: number;
}

function ProgressRing({
  progress,
  size = 72,
  strokeWidth = 7,
  color = Colors.accent,
  trackColor = Colors.surfaceMuted,
  label,
  labelSize,
}: Props) {
  const clamped = Math.max(0, Math.min(1, progress));
  const radius = (size - strokeWidth) / 2;
  const circumference = radius * 2 * Math.PI;
  const animVal = useRef(new Animated.Value(clamped)).current;

  useEffect(() => {
    Animated.spring(animVal, {
      toValue: clamped,
      useNativeDriver: false,
      tension: 65,
      friction: 9,
    }).start();
  }, [clamped, animVal]);

  const strokeDashoffset = animVal.interpolate({
    inputRange: [0, 1],
    outputRange: [circumference, 0],
    extrapolate: 'clamp',
  });

  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={trackColor}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={color}
          strokeWidth={strokeWidth}
          fill="none"
          strokeDasharray={`${circumference} ${circumference}`}
          strokeDashoffset={strokeDashoffset}
          strokeLinecap="round"
          rotation="-90"
          originX={size / 2}
          originY={size / 2}
        />
      </Svg>
      {label !== undefined && (
        <Text
          style={[
            styles.label,
            { color: Colors.textPrimary, fontSize: labelSize ?? Math.max(12, Math.round(size * 0.21)) },
          ]}
        >
          {label}
        </Text>
      )}
    </View>
  );
}

export default React.memo(ProgressRing);

const styles = StyleSheet.create({
  label: {
    fontWeight: '800',
    letterSpacing: -0.3,
  },
});
