import React from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  type SharedValue,
} from 'react-native-reanimated';

import { motion } from '../tokens';

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** Pousse l'échelle vers `to` à ressort (hors composant : la valeur partagée n'est pas un état React). */
function springTo(scale: SharedValue<number>, to: number) {
  scale.value = withSpring(to, motion.press);
}

export interface TappableProps extends Omit<PressableProps, 'style'> {
  /** Échelle à la pression (0,96 par défaut ; 0,985 pour les grandes rangées). */
  pressScale?: number;
  style?: StyleProp<ViewStyle>;
  children?: React.ReactNode;
}

/**
 * Pressable qui rebondit sous le doigt : léger rétrécissement à ressort, retour au relâché.
 * Un seul « toucher » pour toute l'app (boutons, rangées, onglets, cartes).
 */
export function Tappable({
  pressScale = 0.96,
  style,
  onPressIn,
  onPressOut,
  disabled,
  children,
  ...rest
}: TappableProps) {
  const scale = useSharedValue(1);
  const reduced = useReducedMotion();

  const animated = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  const handleIn: PressableProps['onPressIn'] = (e) => {
    if (!reduced && !disabled) springTo(scale, pressScale);
    onPressIn?.(e);
  };
  const handleOut: PressableProps['onPressOut'] = (e) => {
    springTo(scale, 1);
    onPressOut?.(e);
  };

  return (
    <AnimatedPressable
      {...rest}
      disabled={disabled}
      onPressIn={handleIn}
      onPressOut={handleOut}
      style={[style, animated]}
    >
      {children}
    </AnimatedPressable>
  );
}
