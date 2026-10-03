import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
} from 'react-native-reanimated';

import { feelingLabel, t } from '@/i18n';

import { useTheme } from '../ThemeProvider';
import { feelingColor, motion } from '../tokens';

interface Props {
  /** Ressentis 1–5 ; tableau vide → une barre neutre. */
  values: number[];
  height?: number;
  barWidth?: number;
  gap?: number;
  /** Hauteur relative (pourcentage de `height`) plutôt que 4 + v × k px. */
  proportional?: boolean;
  /** Nombre fixe de barres (complété à gauche par des barres neutres) : largeur stable en liste. */
  slots?: number;
  testID?: string;
}

/**
 * Ce que VoiceOver lit pour une série de ressentis : les mots (« Hésitant, Fluide »), pas des
 * chiffres de 1 à 5 sans échelle.
 */
export function feelingsA11yLabel(values: number[]): string {
  return values.length
    ? t('history.feelingsA11y', { list: values.map((v) => feelingLabel(v)).join(', ') })
    : t('history.feelingsNone');
}

/** Mini-histogramme de ressenti ; les barres poussent en cascade à l'apparition. */
export function Sparkline({
  values,
  height = 20,
  barWidth = 4,
  gap = 3,
  proportional,
  slots,
  testID,
}: Props) {
  const { palette } = useTheme();
  const shown = slots ? values.slice(-slots) : values;
  const bars = slots
    ? [...Array.from({ length: slots - shown.length }, () => 0), ...shown]
    : shown.length
      ? shown
      : [0];
  const unit = (height - 4) / 5;
  return (
    <View
      testID={testID}
      style={[styles.row, { height, gap }]}
      accessible
      accessibilityLabel={feelingsA11yLabel(values)}
    >
      {bars.map((v, i) => (
        <Bar
          key={i}
          index={i}
          width={proportional ? undefined : barWidth}
          height={v ? (proportional ? `${v * 20}%` : 4 + v * unit) : proportional ? '6%' : 3}
          color={v ? feelingColor(palette, v) : palette.neutral[800]}
        />
      ))}
    </View>
  );
}

function Bar({
  index,
  width,
  height,
  color,
}: {
  index: number;
  width: number | undefined;
  height: number | `${number}%`;
  color: string;
}) {
  const reduced = useReducedMotion();
  const grow = useSharedValue(reduced ? 1 : 0);
  useEffect(() => {
    if (!reduced) grow.value = withDelay(60 + index * 45, withSpring(1, motion.enter));
  }, [grow, index, reduced]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: grow.value }] }));
  return (
    <Animated.View
      style={[
        {
          width,
          flex: width == null ? 1 : undefined,
          height,
          borderRadius: 2,
          backgroundColor: color,
        },
        styles.bar,
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'flex-end' },
  bar: { transformOrigin: 'bottom' },
});
