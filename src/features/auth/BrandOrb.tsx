import { LinearGradient } from 'expo-linear-gradient';
import { Check } from 'phosphor-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

import { motion, useTheme } from '@/ui';

export type OrbState = 'idle' | 'busy' | 'success';

/**
 * L'orbe vocal en miniature : le même objet que dans la session, qui respire au repos,
 * s'active pendant un envoi et se referme sur une coche quand la session est ouverte.
 * C'est le seul mouvement non déclenché par l'utilisateur sur l'écran de connexion.
 */
export function BrandOrb({ state, size = 84 }: { state: OrbState; size?: number }) {
  const { palette } = useTheme();
  const reduced = useReducedMotion();
  const breath = useSharedValue(0);
  const ring = useSharedValue(0);
  const check = useSharedValue(0);

  useEffect(() => {
    cancelAnimation(breath);
    cancelAnimation(ring);
    if (reduced) {
      breath.value = 0;
      ring.value = 0;
    } else if (state === 'busy') {
      // Envoi : la respiration s'accélère et un anneau s'échappe en boucle.
      breath.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 520, easing: Easing.inOut(Easing.quad) }),
          withTiming(0, { duration: 520, easing: Easing.inOut(Easing.quad) }),
        ),
        -1,
        false,
      );
      ring.value = withRepeat(
        withTiming(1, { duration: 1100, easing: Easing.out(Easing.quad) }),
        -1,
        false,
      );
    } else {
      breath.value = withRepeat(
        withSequence(
          withTiming(1, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
          withTiming(0, { duration: 2200, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        false,
      );
      ring.value = withTiming(0, { duration: 300 });
    }
    check.value =
      state === 'success' ? withSpring(1, motion.enter) : withTiming(0, { duration: 150 });
    return () => {
      cancelAnimation(breath);
      cancelAnimation(ring);
    };
  }, [state, reduced, breath, ring, check]);

  const core = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + breath.value * 0.05 + check.value * 0.08 }],
  }));
  const halo = useAnimatedStyle(() => ({
    opacity: 0.35 + breath.value * 0.3,
    transform: [{ scale: 1.25 + breath.value * 0.12 }],
  }));
  const ripple = useAnimatedStyle(() => ({
    opacity: (1 - ring.value) * 0.5,
    transform: [{ scale: 1 + ring.value * 0.9 }],
  }));
  const mark = useAnimatedStyle(() => ({
    opacity: check.value,
    transform: [{ scale: 0.5 + check.value * 0.5 }],
  }));

  const r = size / 2;
  return (
    <View
      style={{
        width: size * 1.6,
        height: size * 1.6,
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <Animated.View
        style={[
          styles.abs,
          { width: size, height: size, borderRadius: r, backgroundColor: palette.accentRamp[500] },
          halo,
        ]}
      />
      <Animated.View
        style={[
          styles.abs,
          {
            width: size,
            height: size,
            borderRadius: r,
            borderWidth: 1.5,
            borderColor: palette.accentRamp[300],
          },
          ripple,
        ]}
      />
      <Animated.View
        style={[{ width: size, height: size, borderRadius: r }, palette.shadow.glow, core]}
      >
        <LinearGradient
          colors={palette.gradient.primary}
          start={{ x: 0.1, y: 0 }}
          end={{ x: 0.9, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: r }]}
        />
        {/* Trois barres : la voix au repos, comme sur l'accueil. */}
        <View style={styles.bars}>
          {[0.42, 0.7, 0.5].map((h, i) => (
            <View
              key={i}
              style={{
                width: size * 0.07,
                height: size * h * 0.55,
                borderRadius: size,
                backgroundColor: `${palette.onPrimary}e6`,
              }}
            />
          ))}
        </View>
        <Animated.View
          style={[styles.mark, { backgroundColor: palette.gradient.primary[1] }, mark]}
        >
          <Check size={size * 0.36} weight="bold" color={palette.onPrimary} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  abs: { position: 'absolute' },
  bars: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
  },
  mark: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
