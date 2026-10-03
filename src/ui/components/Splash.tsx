import React, { useEffect } from 'react';
import { Pressable, Text as RNText, StyleSheet, View } from 'react-native';
import Animated, {
  Easing,
  cancelAnimation,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';

import { t } from '@/i18n';

import { brand, palettes } from '../tokens';

/**
 * La marque, dans la géométrie du favicon (viewBox 32) : cinq barres de voix.
 * `MARK_WIDTH` = `imageWidth` du splash natif (app.json), pour que le passage natif → JS
 * ne bouge pas d'un pixel.
 */
export const MARK_WIDTH = 200;
const UNIT = MARK_WIDTH / 32;
const BARS = [
  { x: 6.5, h: 6 },
  { x: 10.8, h: 13 },
  { x: 15.1, h: 20 },
  { x: 19.4, h: 11 },
  { x: 23.7, h: 6 },
];
const BAR_W = 2.6 * UNIT;

/**
 * Écran d'attente (migrations, restauration de session) : même fond indigo et même marque que
 * le splash natif, puis les barres se mettent à respirer comme une voix.
 * Hors ThemeProvider, et parfois avant le chargement des polices : couleurs prises dans les
 * tokens et textes en `Text` natif (le `Text` de l'app exige le thème).
 */
export function Splash({ error, onRetry }: { error?: Error | null; onRetry?: () => void }) {
  return (
    <View style={[styles.root, { backgroundColor: brand.indigo }]} testID="splash">
      {error ? <SplashError error={error} onRetry={onRetry} /> : <BrandMark animated />}
    </View>
  );
}

/**
 * La base n'a pas pu s'ouvrir : un message traduit et « Réessayer ». Le détail technique est
 * journalisé par l'appelant ; il ne s'affiche qu'en développement.
 */
function SplashError({ error, onRetry }: { error: Error; onRetry?: () => void }) {
  const p = palettes.dark;
  return (
    <View style={styles.error} accessibilityRole="alert">
      <BrandMark width={72} />
      <RNText style={[styles.title, { color: p.neutral[100] }]}>{t('common.dbError')}</RNText>
      <RNText style={[styles.body, { color: p.neutral[300] }]}>{t('common.dbErrorHint')}</RNText>
      {__DEV__ ? (
        <RNText style={[styles.body, { color: p.neutral[500] }]}>{error.message}</RNText>
      ) : null}
      {onRetry ? (
        <Pressable
          accessibilityRole="button"
          onPress={onRetry}
          style={({ pressed }) => [styles.button, { opacity: pressed ? 0.8 : 1 }]}
          testID="splash-retry"
        >
          <RNText style={[styles.buttonLabel, { color: brand.indigo }]}>{t('common.retry')}</RNText>
        </Pressable>
      ) : null}
    </View>
  );
}

/** Les cinq barres, blanches, à la taille du splash natif ; `animated` les fait respirer. */
export function BrandMark({
  animated = false,
  width = MARK_WIDTH,
  color = '#ffffff',
}: {
  animated?: boolean;
  width?: number;
  color?: string;
}) {
  const scale = width / MARK_WIDTH;
  return (
    <View style={{ width, height: width, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{ width: MARK_WIDTH, height: MARK_WIDTH, transform: [{ scale }] }}
        accessible={false}
      >
        {BARS.map((b, i) => (
          <Bar key={i} index={i} x={b.x * UNIT} h={b.h * UNIT} animated={animated} color={color} />
        ))}
      </View>
    </View>
  );
}

function Bar({
  index,
  x,
  h,
  animated,
  color,
}: {
  index: number;
  x: number;
  h: number;
  animated: boolean;
  color: string;
}) {
  const reduced = useReducedMotion();
  const v = useSharedValue(1);
  useEffect(() => {
    if (!animated || reduced) return;
    // Cascade lente depuis le centre : les barres hautes s'ouvrent plus, les petites moins.
    const amp = 0.14 + (h / (20 * UNIT)) * 0.16;
    v.value = withDelay(
      400 + Math.abs(index - 2) * 120,
      withRepeat(
        withSequence(
          withTiming(1 + amp, { duration: 700, easing: Easing.inOut(Easing.sin) }),
          withTiming(1 - amp * 0.6, { duration: 700, easing: Easing.inOut(Easing.sin) }),
        ),
        -1,
        true,
      ),
    );
    return () => cancelAnimation(v);
  }, [animated, reduced, index, h, v]);
  const style = useAnimatedStyle(() => ({ transform: [{ scaleY: v.value }] }));
  return (
    <Animated.View
      style={[
        styles.bar,
        { left: x, top: 16 * UNIT - h / 2, width: BAR_W, height: h, backgroundColor: color },
        style,
      ]}
    />
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 },
  bar: { position: 'absolute', borderRadius: 999 },
  error: { alignItems: 'center', gap: 12, maxWidth: 320 },
  title: { fontSize: 17, lineHeight: 23, fontWeight: '600', textAlign: 'center' },
  body: { fontSize: 15, lineHeight: 21, textAlign: 'center' },
  button: {
    marginTop: 8,
    minHeight: 48,
    paddingHorizontal: 28,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#ffffff',
  },
  buttonLabel: { fontSize: 15, fontWeight: '600' },
});
