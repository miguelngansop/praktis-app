import React, { useEffect } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';
import { radius } from '../tokens';
import { Text } from './Text';

interface Props {
  /** Ligne d'état affichée au-dessus des barres (« L'IA réécrit le modèle… »). */
  label?: string;
  /** Largeurs des barres. */
  widths?: DimensionValue[];
  testID?: string;
}

/** Squelette scintillant pendant qu'une réponse IA arrive. */
export function Skeleton({ label, widths = ['100%', '88%', '62%'], testID }: Props) {
  const { palette } = useTheme();
  const opacity = useSharedValue(0.25);

  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(withTiming(0.7, { duration: 700 }), withTiming(0.25, { duration: 700 })),
      -1,
      false,
    );
    return () => cancelAnimation(opacity);
  }, [opacity]);

  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return (
    <View
      testID={testID}
      style={[styles.card, { backgroundColor: palette.surface }]}
      accessibilityLabel={label}
      accessibilityRole="progressbar"
    >
      {label ? (
        <Animated.View style={style}>
          <Text variant="caption12" color="accent400">
            {label}
          </Text>
        </Animated.View>
      ) : null}
      {widths.map((w, i) => (
        <Animated.View
          key={i}
          style={[styles.bar, { width: w, backgroundColor: palette.neutral[800] }, style]}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, padding: 20, gap: 12 },
  bar: { height: 12, borderRadius: 6 },
});
