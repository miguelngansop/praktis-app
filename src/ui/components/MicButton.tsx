import { Microphone, Stop } from 'phosphor-react-native';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';

interface Props {
  recording: boolean;
  onPress: () => void;
  size?: 78 | 54 | 34;
  disabled?: boolean;
  testID?: string;
}

/** Bouton micro : contour accent, fond accent-800 et anneau pulsant pendant l'enregistrement. */
export function MicButton({ recording, onPress, size = 78, disabled, testID }: Props) {
  const { palette } = useTheme();
  const pulse = useSharedValue(0);

  useEffect(() => {
    if (recording) {
      pulse.value = withRepeat(withTiming(1, { duration: 1600 }), -1, false);
    } else {
      cancelAnimation(pulse);
      pulse.value = 0;
    }
    return () => cancelAnimation(pulse);
  }, [recording, pulse]);

  const ring = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + pulse.value * 0.35 }],
    opacity: 0.55 * (1 - pulse.value),
  }));

  const iconSize = size >= 78 ? 28 : size >= 54 ? 20 : 15;

  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={recording ? "Arrêter l'enregistrement" : 'Commencer à enregistrer'}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderColor: palette.accent,
          backgroundColor: recording ? palette.accentRamp[800] : 'transparent',
          opacity: disabled ? 0.45 : 1,
        },
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.ring, { borderColor: palette.accent }, ring]}
      />
      {recording ? (
        <Stop size={iconSize} weight="fill" color={palette.accentRamp[200]} />
      ) : (
        <Microphone size={iconSize} weight="fill" color={palette.accentRamp[200]} />
      )}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 999, borderWidth: 1, alignItems: 'center', justifyContent: 'center' },
  ring: {
    position: 'absolute',
    top: -1,
    left: -1,
    right: -1,
    bottom: -1,
    borderRadius: 999,
    borderWidth: 1,
  },
});
