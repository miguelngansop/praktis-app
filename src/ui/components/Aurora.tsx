import React, { useEffect } from 'react';
import { StyleSheet, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  type SharedValue,
  cancelAnimation,
  useAnimatedStyle,
  useDerivedValue,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';

import { useTheme } from '../ThemeProvider';
import { useScreenActive } from '../useScreenActive';

interface Props {
  /**
   * Énergie 0–1 (niveau micro) : l'aurore s'éclaircit et gonfle avec la voix.
   * Absent ou 0 : dérive lente au repos.
   */
  energy?: number;
  /** Intensité de base (0–1) ; plus faible sur les écrans denses. */
  intensity?: number;
}

/** Position de chaque halo en fraction de l'écran, et son cycle de dérive. */
const BLOBS = [
  { x: 0.15, y: 0.08, r: 0.55, dx: 40, dy: 28, period: 14_000, opacity: 0.55 },
  { x: 0.9, y: 0.3, r: 0.45, dx: -34, dy: 40, period: 19_000, opacity: 0.4 },
  { x: 0.4, y: 0.95, r: 0.5, dx: 30, dy: -24, period: 23_000, opacity: 0.35 },
] as const;

/**
 * Aurore : trois halos aux couleurs du logo qui dérivent lentement derrière l'écran.
 * Pendant une prise, `energy` les fait respirer avec la voix — l'écran entier réagit.
 */
export function Aurora({ energy = 0, intensity = 1 }: Props) {
  const { palette, name } = useTheme();
  const { width, height } = useWindowDimensions();
  const active = useScreenActive();
  const level = useSharedValue(0);

  useEffect(() => {
    level.value = withSpring(Math.max(0, Math.min(1, energy)), { damping: 14, stiffness: 120 });
  }, [energy, level]);

  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible={false}>
      {BLOBS.map((b, i) => (
        <Blob
          key={i}
          color={palette.aurora[i]!}
          cx={b.x * width}
          cy={b.y * height}
          radius={b.r * width}
          dx={b.dx}
          dy={b.dy}
          period={b.period}
          opacity={b.opacity * intensity * (name === 'dark' ? 1 : 0.9)}
          level={level}
          index={i}
          paused={!active}
        />
      ))}
    </View>
  );
}

function Blob({
  color,
  cx,
  cy,
  radius,
  dx,
  dy,
  period,
  opacity,
  level,
  index,
  paused,
}: {
  color: string;
  cx: number;
  cy: number;
  radius: number;
  dx: number;
  dy: number;
  period: number;
  opacity: number;
  level: SharedValue<number>;
  index: number;
  paused: boolean;
}) {
  const drift = useSharedValue(0);
  const reduced = useReducedMotion();

  useEffect(() => {
    if (reduced) {
      drift.value = 0.5;
      return;
    }
    // Écran caché ou app en arrière-plan : la dérive se fige là où elle est.
    if (paused) {
      cancelAnimation(drift);
      return;
    }
    drift.value = withRepeat(
      withSequence(
        withTiming(1, { duration: period, easing: Easing.inOut(Easing.sin) }),
        withTiming(0, { duration: period, easing: Easing.inOut(Easing.sin) }),
      ),
      -1,
      false,
    );
    return () => cancelAnimation(drift);
  }, [drift, paused, period, reduced]);

  // La voix gonfle chaque halo un peu différemment : le premier réagit le plus.
  const gain = useDerivedValue(() => level.value * (index === 0 ? 0.45 : 0.25));

  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, opacity + level.value * 0.35),
    transform: [
      { translateX: cx - radius + drift.value * dx },
      { translateY: cy - radius + drift.value * dy },
      { scale: 1 + gain.value + drift.value * 0.06 },
    ],
  }));

  const size = radius * 2;
  return (
    <Animated.View style={[styles.blob, { width: size, height: size }, style]}>
      <Svg width={size} height={size} viewBox="0 0 100 100">
        <Defs>
          <RadialGradient id={`aurora-${index}`} cx="50%" cy="50%" r="50%">
            <Stop offset="0%" stopColor={color} stopOpacity={1} />
            <Stop offset="55%" stopColor={color} stopOpacity={0.35} />
            <Stop offset="100%" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Ellipse cx="50" cy="50" rx="50" ry="50" fill={`url(#aurora-${index})`} />
      </Svg>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  blob: { position: 'absolute', top: 0, left: 0 },
});
