import MaskedView from '@react-native-masked-view/masked-view';
import { BlurView } from 'expo-blur';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';

const AnimatedBlur = Animated.createAnimatedComponent(BlurView);

interface Props {
  children: React.ReactNode;
  /** 0 → rien ; 1 → flou et voile pleins. Piloté par le défilement, donc continu. Absent : 1. */
  progress?: SharedValue<number>;
  /** Côté qui s'estompe : `bottom` pour un header, `top` pour un pied. */
  edge?: 'bottom' | 'top';
  /** Hauteur, au-delà du contenu, sur laquelle le flou s'évanouit (déborde sur ce qui suit). */
  fade?: number;
  style?: StyleProp<ViewStyle>;
  onLayout?: React.ComponentProps<typeof View>['onLayout'];
}

/**
 * Voile flouté sans bord : un côté s'estompe (masque en dégradé) au lieu de finir par un trait.
 * Le contenu qui passe dessous se fond dans le voile, rien ne « coupe » l'écran.
 */
export function FadingBlur({
  children,
  progress,
  edge = 'bottom',
  fade = 36,
  style,
  onLayout,
}: Props) {
  const { palette, name } = useTheme();
  const full = useSharedValue(1);
  const p = progress ?? full;

  const blurProps = useAnimatedProps(() => ({ intensity: p.value * 40 }));
  const veil = useAnimatedStyle(() => ({ opacity: p.value * 0.9 }));
  const bottom = edge === 'bottom';

  return (
    <View
      style={[style, bottom ? { marginBottom: -fade } : { marginTop: -fade }]}
      pointerEvents="box-none"
      onLayout={onLayout}
    >
      <MaskedView
        pointerEvents="none"
        style={StyleSheet.absoluteFill}
        maskElement={
          <LinearGradient
            colors={bottom ? ['#000', '#000', 'transparent'] : ['transparent', '#000', '#000']}
            locations={bottom ? [0, 0.72, 1] : [0, 0.28, 1]}
            style={StyleSheet.absoluteFill}
          />
        }
      >
        <AnimatedBlur tint={name} animatedProps={blurProps} style={StyleSheet.absoluteFill} />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: palette.bg }, veil]} />
      </MaskedView>
      <View style={bottom ? { paddingBottom: fade } : { paddingTop: fade }}>{children}</View>
    </View>
  );
}
