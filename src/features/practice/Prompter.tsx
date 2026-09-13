import { LinearGradient } from 'expo-linear-gradient';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { WordText } from '@/features/model/WordText';
import { useTheme } from '@/ui';

export const PROMPTER_SPEEDS = { slow: 12, normal: 20, fast: 32 } as const;
export type PrompterSpeed = keyof typeof PROMPTER_SPEEDS;

interface Props {
  text: string;
  /** Mot surligné (lecture TTS). */
  current: number;
  /** Mode prompteur (pendant l'enregistrement) : 21 px, masque, défilement. */
  active: boolean;
  speed: PrompterSpeed;
  /** Flou du texte (mode « Masquer »). */
  hidden: boolean;
}

const HEIGHT = 160;

/** Texte du modèle : lecture 15 px au repos, prompteur défilant 21 px pendant la prise (F-42, F-43). */
export function Prompter({ text, current, active, speed, hidden }: Props) {
  const { palette } = useTheme();
  const y = useSharedValue(0);
  const contentHeight = useRef(0);
  const [measured, setMeasured] = useState(0);

  useEffect(() => {
    if (!active) {
      cancelAnimation(y);
      y.value = withTiming(0, { duration: 200 });
      return;
    }
    const max = Math.max(0, contentHeight.current - HEIGHT);
    if (max === 0) return;
    const pxPerSec = PROMPTER_SPEEDS[speed];
    y.value = 0;
    y.value = withTiming(-max, { duration: (max / pxPerSec) * 1000 });
    return () => cancelAnimation(y);
  }, [active, speed, y, measured]);

  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));

  return (
    <View style={active ? { height: HEIGHT, overflow: 'hidden' } : undefined}>
      <Animated.View
        style={[
          active ? { paddingTop: 24, paddingBottom: 120 } : null,
          style,
          hidden ? styles.hidden : null,
        ]}
        onLayout={(e) => {
          contentHeight.current = e.nativeEvent.layout.height;
          setMeasured(e.nativeEvent.layout.height);
        }}
      >
        <WordText
          text={text}
          current={current}
          allActive={active}
          fontSize={active ? 21 : 15}
          lineHeight={1.55}
        />
      </Animated.View>
      {active ? (
        <>
          <LinearGradient
            pointerEvents="none"
            colors={[palette.surface, `${palette.surface}00`]}
            style={[styles.fade, { top: 0 }]}
          />
          <LinearGradient
            pointerEvents="none"
            colors={[`${palette.surface}00`, palette.surface]}
            style={[styles.fade, { bottom: 0 }]}
          />
        </>
      ) : null}
      {hidden ? (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { backgroundColor: `${palette.surface}b8` }]}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  fade: { position: 'absolute', left: 0, right: 0, height: 24 },
  hidden: { opacity: 0.35 },
});
