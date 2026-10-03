import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, useReducedMotion, withSpring } from 'react-native-reanimated';

import { useTheme } from '../ThemeProvider';
import { motion } from '../tokens';
import { Tappable } from './Tappable';
import { Text } from './Text';

interface Props {
  options: { label: string; accessibilityLabel?: string }[];
  selected: number;
  onChange: (index: number) => void;
  height?: number;
  testID?: string;
}

const PAD = 2;

/** Contrôle segmenté à l'iOS : piste arrondie, curseur qui glisse sous l'option choisie. */
export function SegmentedControl({ options, selected, onChange, height = 36, testID }: Props) {
  const { palette, name } = useTheme();
  const [width, setWidth] = useState(0);
  const segment = options.length ? (width - PAD * 2) / options.length : 0;
  const reduced = useReducedMotion();

  // Mouvement réduit : le curseur se pose directement sous l'option choisie.
  const thumb = useAnimatedStyle(() => ({
    width: segment,
    transform: [
      { translateX: reduced ? selected * segment : withSpring(selected * segment, motion.snap) },
    ],
  }));

  return (
    <View
      testID={testID}
      accessibilityRole="tablist"
      onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      style={[styles.track, { height, backgroundColor: `${palette.text}14` }]}
    >
      {segment > 0 ? (
        <Animated.View
          pointerEvents="none"
          style={[
            styles.thumb,
            {
              height: height - PAD * 2,
              backgroundColor: name === 'dark' ? `${palette.accent}40` : palette.surface,
            },
            palette.shadow.sm,
            thumb,
          ]}
        />
      ) : null}
      {options.map((o, i) => {
        const on = i === selected;
        return (
          <Tappable
            key={i}
            pressScale={0.95}
            accessibilityRole="tab"
            accessibilityState={{ selected: on }}
            accessibilityLabel={o.accessibilityLabel ?? o.label}
            onPress={() => onChange(i)}
            style={styles.option}
          >
            <Text
              variant="caption13"
              weight="medium"
              color={on ? 'text' : 'neutral400'}
              numberOfLines={1}
              adjustsFontSizeToFit
              // Piste de hauteur fixe : au-delà, le libellé rétrécit pour tenir.
              maxFontSizeMultiplier={1.3}
            >
              {o.label}
            </Text>
          </Tappable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  track: { flexDirection: 'row', borderRadius: 10, padding: PAD },
  thumb: { position: 'absolute', top: PAD, left: PAD, borderRadius: 8 },
  option: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 },
});
