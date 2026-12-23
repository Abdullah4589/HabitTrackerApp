import React, { useEffect, useRef } from 'react';
import { Animated, View, Text, StyleSheet } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { useTheme } from '../useTheme';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

interface Props {
  progress: number;
  size?: number;
  strokeWidth?: number;
  color?: string;
  trackColor?: string;
  label?: string;
  labelSize?: number;
  labelColor?: string;
}

function ProgressRing({
  progress,
  size = 72,
  strokeWidth = 7,
  color,
  trackColor,
  label,
  labelSize,
  labelColor,
}: Props) {
  const { colors } = useTheme();
  const ringColor = color ?? colors.accent;
  const ringTrack = trackColor ?? colors.surfaceMuted;
  const textCol = labelColor ?? colors.textPrimary;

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
          stroke={ringTrack}
          strokeWidth={strokeWidth}
          fill="none"
        />
        <AnimatedCircle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke={ringColor}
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
            { color: textCol, fontSize: labelSize ?? Math.max(12, Math.round(size * 0.21)) },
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
    letterSpacing: -0.4,
  },
});
