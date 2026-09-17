import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';
import { motion } from '../tokens';

interface Props {
  /** Avancement 0–1. */
  progress: number;
  height?: number;
  /** Suit un flux continu (lecture) : interpolation courte ; sinon ressort (jauge). */
  live?: boolean;
  style?: ViewStyle;
  accessibilityLabel?: string;
  accessibilityValue?: { min: number; max: number; now: number };
}

/** Barre de progression fine : remplissage en dégradé lavande → violet, avancée animée. */
export function GradientBar({
  progress,
  height = 4,
  live,
  style,
  accessibilityLabel,
  accessibilityValue,
}: Props) {
  const { palette } = useTheme();
  const [width, setWidth] = useState(0);
  const p = useSharedValue(0);

  useEffect(() => {
    const v = Math.max(0, Math.min(1, progress));
    p.value = live ? withTiming(v, { duration: 120 }) : withSpring(v, motion.enter);
  }, [live, p, progress]);

  const fill = useAnimatedStyle(() => ({ width: width * p.value }));

  return (
    <View
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible={!!accessibilityLabel || !!accessibilityValue}
      accessibilityRole={accessibilityValue ? 'progressbar' : undefined}
      accessibilityLabel={accessibilityLabel}
      accessibilityValue={accessibilityValue}
      style={[
        styles.track,
        { height, borderRadius: height / 2, backgroundColor: `${palette.text}14` },
        style,
      ]}
    >
      <Animated.View style={[styles.fill, fill]}>
        <LinearGradient
          colors={palette.gradient.primary}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  track: { overflow: 'hidden' },
  fill: { height: '100%', borderRadius: 999, overflow: 'hidden' },
});
