import React, { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';

import { feelingColor, useTheme } from '@/ui';

interface Props {
  /** Ressentis 1–5, de la première à la dernière session. */
  values: number[];
  height?: number;
}

const PAD_X = 14;
const PAD_Y = 8;

/**
 * La courbe d'un entraînement : une session par point, sa couleur dit le ressenti, une ligne
 * les relie. Cinq lignes-guides rappellent l'échelle. Une seule session : un seul point, la
 * courbe attendra la suivante — pas de barre pleine qui ressemble à une jauge.
 */
export function FeelingChart({ values, height = 92 }: Props) {
  const { palette } = useTheme();
  const [width, setWidth] = useState(0);
  const n = values.length;
  const innerW = Math.max(0, width - PAD_X * 2);
  const innerH = height - PAD_Y * 2;
  const x = (i: number) => PAD_X + (n > 1 ? (i * innerW) / (n - 1) : 0);
  const y = (v: number) => PAD_Y + innerH - ((v - 1) / 4) * innerH;
  const points = values.map((v, i) => ({ x: x(i), y: y(v), v }));
  const path = points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
    .join(' ');
  const last = points.at(-1);

  return (
    <View
      style={{ height }}
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      accessible
      accessibilityLabel={`Ressentis : ${values.join(', ') || 'aucun'}`}
    >
      {width > 0 ? (
        <Svg width={width} height={height}>
          {[1, 2, 3, 4, 5].map((v) => (
            <Line
              key={v}
              x1={PAD_X}
              x2={width - PAD_X}
              y1={y(v)}
              y2={y(v)}
              stroke={palette.hairline}
              strokeWidth={1}
              strokeDasharray={v === 1 || v === 5 ? undefined : '2 5'}
            />
          ))}
          {n > 1 ? (
            <Path
              d={path}
              stroke={palette.accentRamp[400]}
              strokeWidth={2}
              strokeLinejoin="round"
              strokeLinecap="round"
              fill="none"
              opacity={0.7}
            />
          ) : null}
          {points.map((p, i) => (
            <Circle
              key={i}
              cx={p.x}
              cy={p.y}
              r={i === n - 1 ? 5 : 3.5}
              fill={feelingColor(palette, p.v)}
              stroke={palette.surface}
              strokeWidth={i === n - 1 ? 2 : 1.5}
            />
          ))}
          {last ? (
            <Circle
              cx={last.x}
              cy={last.y}
              r={10}
              fill="none"
              stroke={feelingColor(palette, last.v)}
              strokeWidth={1}
              opacity={0.45}
            />
          ) : null}
        </Svg>
      ) : null}
    </View>
  );
}
