import React from 'react';
import { StyleSheet, View } from 'react-native';

import { useTheme } from '../ThemeProvider';
import { feelingColor } from '../tokens';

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

/** Mini-histogramme de ressenti, coloré comme `barColor` dans la maquette. */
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
      accessibilityLabel={`Ressentis : ${values.join(', ') || 'aucun'}`}
    >
      {bars.map((v, i) => (
        <View
          key={i}
          style={{
            width: proportional ? undefined : barWidth,
            flex: proportional ? 1 : undefined,
            borderRadius: 2,
            height: v ? (proportional ? `${v * 20}%` : 4 + v * unit) : proportional ? '6%' : 3,
            backgroundColor: v ? feelingColor(palette, v) : palette.neutral[800],
          }}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', alignItems: 'flex-end' } });
