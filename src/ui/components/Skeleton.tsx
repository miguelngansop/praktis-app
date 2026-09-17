import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useState } from 'react';
import { StyleSheet, View, type DimensionValue } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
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

/** Squelette pendant qu'une réponse IA arrive : un reflet lavande balaie la carte, le libellé respire. */
export function Skeleton({ label, widths = ['100%', '88%', '62%'], testID }: Props) {
  const { palette } = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const sweep = useSharedValue(0);
  const breath = useSharedValue(0.6);

  useEffect(() => {
    if (reduced) return;
    sweep.value = withRepeat(
      withTiming(1, { duration: 1500, easing: Easing.inOut(Easing.quad) }),
      -1,
      false,
    );
    breath.value = withRepeat(
      withSequence(withTiming(1, { duration: 800 }), withTiming(0.6, { duration: 800 })),
      -1,
      false,
    );
    return () => {
      cancelAnimation(sweep);
      cancelAnimation(breath);
    };
  }, [breath, reduced, sweep]);

  const shine = useAnimatedStyle(() => ({
    transform: [{ translateX: -width + sweep.value * width * 2 }],
  }));
  const pulse = useAnimatedStyle(() => ({ opacity: breath.value }));

  return (
    <View
      testID={testID}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.card, { backgroundColor: palette.glass, borderColor: palette.glassBorder }]}
      accessibilityLabel={label}
      accessibilityRole="progressbar"
    >
      {label ? (
        <Animated.View style={pulse}>
          <Text variant="caption12" color="accent400" weight="medium">
            {label}
          </Text>
        </Animated.View>
      ) : null}
      {widths.map((w, i) => (
        <View key={i} style={[styles.bar, { width: w, backgroundColor: `${palette.accent}22` }]} />
      ))}
      {width > 0 ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shine]}>
          <LinearGradient
            colors={['transparent', `${palette.accentRamp[300]}33`, 'transparent']}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={{ width, height: '100%' }}
          />
        </Animated.View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: { borderRadius: radius.card, borderWidth: 1, padding: 20, gap: 12, overflow: 'hidden' },
  bar: { height: 12, borderRadius: 6 },
});
