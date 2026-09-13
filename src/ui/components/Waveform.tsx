import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';

/** Au repos, les barres gardent leur hauteur de base (rendu de la maquette). */
const REST = 1;
const HEIGHTS = [40, 70, 100, 55, 85, 35, 65, 95, 45, 75, 100, 50, 80, 38, 68];

interface Props {
  /** Anime les barres (enregistrement en cours). */
  active: boolean;
  /** Niveau micro 0–1 (module l'amplitude quand disponible). */
  level?: number;
  height?: number;
  bars?: number;
  /** Barres à largeur fixe 3 px centrées (contexte) ou étirées (session). */
  stretch?: boolean;
  testID?: string;
}

/** Forme d'onde décorative : barres qui pulsent en cascade, grises au repos. */
export function Waveform({ active, level, height = 54, bars = 15, stretch, testID }: Props) {
  const { palette } = useTheme();
  const color = active ? palette.accent : palette.neutral[800];
  return (
    <View testID={testID} style={[styles.row, { height, gap: stretch ? 2 : 3 }]} accessible={false}>
      {Array.from({ length: bars }).map((_, i) => (
        <Bar
          key={i}
          index={i}
          base={HEIGHTS[i % HEIGHTS.length] ?? 60}
          active={active}
          level={level}
          color={color}
          stretch={!!stretch}
        />
      ))}
    </View>
  );
}

function Bar({
  index,
  base,
  active,
  level,
  color,
  stretch,
}: {
  index: number;
  base: number;
  active: boolean;
  level?: number;
  color: string;
  stretch: boolean;
}) {
  const scale = useSharedValue(REST);

  useEffect(() => {
    if (active) {
      scale.value = withDelay(
        index * 80,
        withRepeat(
          withSequence(withTiming(1, { duration: 450 }), withTiming(0.28, { duration: 450 })),
          -1,
          false,
        ),
      );
    } else {
      cancelAnimation(scale);
      scale.value = withTiming(REST, { duration: 200 });
    }
    return () => cancelAnimation(scale);
  }, [active, index, scale]);

  const style = useAnimatedStyle(() => ({
    transform: [{ scaleY: scale.value * (level == null ? 1 : 0.4 + level * 0.6) }],
  }));

  return (
    <Animated.View
      style={[
        { height: `${base}%`, borderRadius: 2, backgroundColor: color },
        stretch ? styles.stretch : styles.fixed,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  fixed: { width: 3 },
  stretch: { flex: 1 },
});
