import { LinearGradient } from 'expo-linear-gradient';
import { Microphone, Stop } from 'phosphor-react-native';
import React, { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { t } from '@/i18n';

import { useTheme } from '../ThemeProvider';
import { radius } from '../tokens';
import { Tappable } from './Tappable';

interface Props {
  recording: boolean;
  onPress: () => void;
  size?: 78 | 54 | 34;
  disabled?: boolean;
  testID?: string;
}

/**
 * Bouton micro : au repos, verre à contour accent ; en enregistrement, dégradé plein avec halo
 * et deux anneaux qui s'échappent en cadence (comme une onde qui part de la voix).
 */
export function MicButton({ recording, onPress, size = 78, disabled, testID }: Props) {
  const { palette } = useTheme();
  const reduced = useReducedMotion();
  const a = useSharedValue(0);
  const b = useSharedValue(0);

  useEffect(() => {
    if (recording && !reduced) {
      a.value = withRepeat(withTiming(1, { duration: 1800 }), -1, false);
      b.value = withDelay(900, withRepeat(withTiming(1, { duration: 1800 }), -1, false));
    } else {
      cancelAnimation(a);
      cancelAnimation(b);
      a.value = 0;
      b.value = 0;
    }
    return () => {
      cancelAnimation(a);
      cancelAnimation(b);
    };
  }, [recording, reduced, a, b]);

  const ringA = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + a.value * 0.6 }],
    opacity: 0.6 * (1 - a.value),
  }));
  const ringB = useAnimatedStyle(() => ({
    transform: [{ scale: 1 + b.value * 0.6 }],
    opacity: 0.6 * (1 - b.value),
  }));

  const iconSize = size >= 78 ? 30 : size >= 54 ? 20 : 15;
  const iconColor = recording ? palette.onPrimary : palette.accentRamp[200];

  return (
    <Tappable
      testID={testID}
      accessibilityRole="button"
      accessibilityLabel={recording ? t('practice.stopRecording') : t('practice.startRecording')}
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      pressScale={0.92}
      style={[
        styles.base,
        {
          width: size,
          height: size,
          borderColor: recording ? 'transparent' : palette.accent,
          backgroundColor: recording ? 'transparent' : `${palette.accent}1f`,
          opacity: disabled ? 0.45 : 1,
        },
        recording ? palette.shadow.glow : null,
      ]}
    >
      <Animated.View
        pointerEvents="none"
        style={[styles.ring, { borderColor: palette.accent }, ringA]}
      />
      <Animated.View
        pointerEvents="none"
        style={[styles.ring, { borderColor: palette.accentRamp[400] }, ringB]}
      />
      {recording ? (
        <LinearGradient
          pointerEvents="none"
          colors={palette.gradient.primary}
          start={{ x: 0, y: 0 }}
          end={{ x: 1, y: 1 }}
          style={[StyleSheet.absoluteFill, { borderRadius: radius.pill }]}
        />
      ) : null}
      {recording ? (
        <Stop size={iconSize} weight="fill" color={iconColor} />
      ) : (
        <Microphone size={iconSize} weight="fill" color={iconColor} />
      )}
    </Tappable>
  );
}

const styles = StyleSheet.create({
  base: {
    borderRadius: radius.pill,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  ring: {
    position: 'absolute',
    top: -1,
    left: -1,
    right: -1,
    bottom: -1,
    borderRadius: radius.pill,
    borderWidth: 1.5,
  },
});
