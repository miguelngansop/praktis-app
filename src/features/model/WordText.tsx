import React, { useMemo } from 'react';
import { StyleSheet, Text as RNText, View, type StyleProp, type ViewStyle } from 'react-native';

import { font, useTheme } from '@/ui';

interface Props {
  text: string;
  /** Index du mot en cours (surligné) ; les précédents sont pleins, les suivants gris. */
  current: number;
  /** Tous les mots en couleur pleine (pendant l'enregistrement). */
  allActive?: boolean;
  fontSize?: number;
  lineHeight?: number;
  style?: StyleProp<ViewStyle>;
}

/** Texte du modèle mot à mot, comme la maquette (fond accent-800 sur le mot courant). */
export function WordText({
  text,
  current,
  allActive,
  fontSize = 18,
  lineHeight = 1.6,
  style,
}: Props) {
  const { palette } = useTheme();
  const words = useMemo(() => text.split(/\s+/).filter(Boolean), [text]);
  return (
    <View style={[styles.wrap, style]} accessible accessibilityLabel={text}>
      {words.map((w, i) => (
        <RNText
          key={i}
          style={{
            fontFamily: font.family.regular,
            fontSize,
            lineHeight: fontSize * lineHeight,
            letterSpacing: -0.01 * fontSize,
            paddingHorizontal: 3,
            paddingVertical: 1,
            borderRadius: 4,
            overflow: 'hidden',
            color: allActive || i <= current ? palette.text : palette.neutral[600],
            backgroundColor: i === current ? palette.accentRamp[800] : 'transparent',
          }}
        >
          {w}
        </RNText>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 4, columnGap: 2 },
});
