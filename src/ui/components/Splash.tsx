import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { palettes } from '../tokens';
import { Text } from './Text';

/** Écran d'attente pendant les migrations (hors ThemeProvider : indigo de l'icône, point qui respire). */
export function Splash({ error }: { error?: Error | null }) {
  const p = palettes.dark;
  const breath = useSharedValue(0.6);
  useEffect(() => {
    breath.value = withRepeat(
      withSequence(withTiming(1, { duration: 900 }), withTiming(0.6, { duration: 900 })),
      -1,
      false,
    );
    return () => cancelAnimation(breath);
  }, [breath]);
  const dot = useAnimatedStyle(() => ({
    opacity: breath.value,
    transform: [{ scale: 0.8 + breath.value * 0.3 }],
  }));

  return (
    <View style={[styles.root, { backgroundColor: p.accentRamp[900] }]}>
      <LinearGradient
        colors={[p.accentRamp[900], p.bg]}
        start={{ x: 0, y: 0 }}
        end={{ x: 0, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      {error ? (
        <Text color={p.neutral[300]} align="center">
          {`La base de données n'a pas pu s'ouvrir.\n${error.message}`}
        </Text>
      ) : (
        <Animated.View style={[styles.dot, { backgroundColor: p.accentRamp[400] }, dot]} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  dot: { width: 14, height: 14, borderRadius: 7 },
});
