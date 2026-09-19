import { LinearGradient } from 'expo-linear-gradient';
import { Sparkle } from 'phosphor-react-native';
import React, { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  scrollTo,
  useAnimatedReaction,
  useAnimatedRef,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { t } from '@/i18n';
import { Text, useTheme } from '@/ui';

export const PROMPTER_SPEEDS = { slow: 12, normal: 20, fast: 32 } as const;
export type PrompterSpeed = keyof typeof PROMPTER_SPEEDS;

interface Props {
  text: string;
  current: number;
  active: boolean;
  speed: PrompterSpeed;
  hidden: boolean;
  surface?: string;
}

/**
 * Le texte reste lisible au repos ; le mode mémoire le retire aussi de VoiceOver.
 *
 * Un seul défileur pour les deux modes : à l'écoute, il suit la ligne prononcée ; pendant une
 * prise, il devient un prompteur — le défilement est piloté depuis le fil UI (`scrollTo`), sans
 * vue transformée au-dessus du texte, que Fabric mesure mal (paragraphe sur une seule ligne).
 */
export function Prompter({ text, current, active, speed, hidden, surface }: Props) {
  const { palette } = useTheme();
  const y = useSharedValue(0);
  const [viewport, setViewport] = useState(0);
  const [measured, setMeasured] = useState(0);
  const scroller = useAnimatedRef<Animated.ScrollView>();
  const lines = useRef<{ end: number; y: number; height: number }[]>([]);
  const lastScroll = useRef(0);

  useEffect(() => {
    cancelAnimation(y);
    y.value = 0;
    if (!active || hidden) return;
    const max = Math.max(0, measured - viewport);
    if (max > 0)
      y.value = withTiming(max, {
        duration: (max / PROMPTER_SPEEDS[speed]) * 1000,
        easing: Easing.linear,
      });
    return () => cancelAnimation(y);
  }, [active, hidden, speed, y, measured, viewport]);

  useAnimatedReaction(
    () => y.value,
    (value, previous) => {
      if (active && value !== previous) scrollTo(scroller, 0, value, false);
    },
    [active],
  );

  // La ligne prononcée reste visible pendant l'écoute d'un modèle long.
  useEffect(() => {
    if (active || hidden || !viewport) return;
    const char = text
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, current + 1)
      .join(' ').length;
    const line = lines.current.find((item) => item.end >= char);
    const target = current < 0 ? 0 : Math.max(0, (line?.y ?? 0) - viewport * 0.28);
    if (target !== lastScroll.current) {
      scroller.current?.scrollTo({ y: target, animated: true });
      lastScroll.current = target;
    }
  }, [current, text, active, hidden, viewport, scroller]);

  const tailPad = Math.max(40, viewport - 72);
  const background = surface ?? palette.bg;
  const words = text.split(/\s+/).filter(Boolean);
  const content = (
    <Text
      variant="body18"
      weight="medium"
      style={styles.script}
      accessibilityLabel={text}
      onTextLayout={(event) => {
        let end = 0;
        lines.current = event.nativeEvent.lines.map((line) => {
          end += line.text.length;
          return { end, y: line.y, height: line.height };
        });
      }}
    >
      {words.map((word, i) => (
        <Text
          key={i}
          variant="body18"
          weight="medium"
          style={[
            styles.script,
            {
              color: active || current < 0 || i <= current ? palette.text : palette.neutral[500],
              backgroundColor: !active && i === current ? `${palette.accent}33` : 'transparent',
            },
          ]}
        >
          {i === 0 ? word : ` ${word}`}
        </Text>
      ))}
    </Text>
  );

  return (
    <View style={styles.host} onLayout={(event) => setViewport(event.nativeEvent.layout.height)}>
      {hidden ? (
        <View style={styles.memory}>
          {viewport > 150 ? (
            <View
              style={[
                styles.memoryIcon,
                { backgroundColor: `${palette.accent}14`, borderColor: `${palette.accent}26` },
              ]}
            >
              <Sparkle size={25} weight="duotone" color={palette.accentRamp[300]} />
            </View>
          ) : null}
          <Text variant="body17" weight="semibold" align="center">
            {t('practice.memoryTitle')}
          </Text>
          <Text variant="caption13" color="neutral500" align="center">
            {t('practice.memoryHint')}
          </Text>
        </View>
      ) : (
        <>
          <Animated.ScrollView
            ref={scroller}
            scrollEnabled={!active}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={[styles.content, { paddingBottom: tailPad }]}
            onContentSizeChange={(_, height) => setMeasured(height)}
          >
            {content}
          </Animated.ScrollView>
          <LinearGradient
            pointerEvents="none"
            colors={[`${background}00`, background]}
            style={[styles.fade, { height: Math.min(32, viewport * 0.2) }]}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  host: { flex: 1, overflow: 'hidden' },
  content: { paddingTop: 5 },
  script: { fontSize: 23, lineHeight: 35, letterSpacing: -0.45 },
  fade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  memory: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, paddingBottom: 12 },
  memoryIcon: {
    width: 48,
    height: 48,
    borderRadius: 18,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
});
