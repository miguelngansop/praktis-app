import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  interpolateColor,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
} from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';
import { motion } from '../tokens';
import { Tappable } from './Tappable';

interface Props {
  value: boolean;
  onChange: (v: boolean) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
}

const W = 51;
const H = 31;
const KNOB = 27;

/** Interrupteur 51 × 31 : le bouton glisse à ressort, la piste fond vers l'accent. */
export function Toggle({ value, onChange, accessibilityLabel, disabled, testID }: Props) {
  const { palette } = useTheme();
  const on = useSharedValue(value ? 1 : 0);
  const reduced = useReducedMotion();

  useEffect(() => {
    // Mouvement réduit : le bouton change de côté sans ressort.
    on.value = reduced ? (value ? 1 : 0) : withSpring(value ? 1 : 0, motion.snap);
  }, [on, value, reduced]);

  const track = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [palette.track, palette.accent]),
  }));
  const knob = useAnimatedStyle(() => ({
    transform: [{ translateX: on.value * (W - KNOB - 4) }],
  }));

  return (
    <Tappable
      testID={testID}
      accessibilityRole="switch"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ checked: value, disabled: !!disabled }}
      disabled={disabled}
      onPress={() => onChange(!value)}
      pressScale={0.94}
      hitSlop={8}
      style={{ opacity: disabled ? 0.45 : 1 }}
    >
      <Animated.View style={[styles.track, track]}>
        <Animated.View style={[styles.knob, { backgroundColor: '#ffffff' }, knob]} />
      </Animated.View>
    </Tappable>
  );
}

const styles = StyleSheet.create({
  track: { width: W, height: H, borderRadius: 999, padding: 2, justifyContent: 'center' },
  knob: {
    width: KNOB,
    height: KNOB,
    borderRadius: 999,
    shadowColor: '#000',
    shadowOpacity: 0.3,
    shadowRadius: 4,
    shadowOffset: { width: 0, height: 2 },
    elevation: 2,
  },
});
