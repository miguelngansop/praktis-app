import {
  ArrowRight,
  BellRinging,
  Check,
  Headphones,
  Microphone,
  PencilSimple,
  Sparkle,
} from 'phosphor-react-native';
import React, { useRef, useState } from 'react';
import {
  Image,
  type ImageSourcePropType,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import type { LibraryLevel } from '@/db';
import { LEVEL_GROUPS, groupOf, type LevelGroupKey } from '@/features/library/useLibrary';
import { useSettings } from '@/features/settings/useSettings';
import { t, tList } from '@/i18n';
import { languageByCode } from '@/lib/languages';
import { Aurora, motion, PillButton, Tappable, Text, alpha, useTheme } from '@/ui';

const PAGES = 4;
/** Illustrations vectorielles (fond détouré, WebP) : scripts/onboarding/prepare.py. */
const ART = {
  promise: require('../../../assets/onboarding/promise.webp') as ImageSourcePropType,
  problem: require('../../../assets/onboarding/problem.webp') as ImageSourcePropType,
  how: require('../../../assets/onboarding/how.webp') as ImageSourcePropType,
  level: require('../../../assets/onboarding/level.webp') as ImageSourcePropType,
};
const STEPS = [
  [PencilSimple, 'describe'],
  [Sparkle, 'formulate'],
  [Headphones, 'listen'],
  [Microphone, 'repeat'],
  [BellRinging, 'return'],
] as const;

/**
 * Bienvenue, au premier lancement (PRD §4.2), avec le discours de la page d'attente : la promesse,
 * le problème, comment ça marche, puis le niveau. « Passer » à tout moment ; le niveau se rejoue
 * dans la bibliothèque.
 */
export function OnboardingScreen() {
  const { palette } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { settings, update } = useSettings();
  const scroll = useRef<ScrollView>(null);
  const [page, setPage] = useState(0);
  const [group, setGroup] = useState<LevelGroupKey>(groupOf(settings.libraryLevel).key);
  const last = page === PAGES - 1;

  const goTo = (i: number) => {
    scroll.current?.scrollTo({ x: i * width, animated: true });
    setPage(i);
  };
  const onScroll = (e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const i = Math.round(e.nativeEvent.contentOffset.x / width);
    if (i !== page) setPage(Math.max(0, Math.min(PAGES - 1, i)));
  };
  const finish = () => {
    const level = LEVEL_GROUPS.find((g) => g.key === group)!.setting as LibraryLevel;
    update({ onboardingDone: true, libraryLevel: level });
  };
  const skip = () => update({ onboardingDone: true });

  return (
    <View style={[styles.flex, { backgroundColor: palette.bg }]} testID="onboarding">
      <Aurora />
      <View style={[styles.topRow, { paddingTop: insets.top + 8 }]}>
        {!last ? (
          <PillButton
            label={t('onboarding.skip')}
            variant="ghost"
            height={36}
            block={false}
            onPress={skip}
            style={{ marginRight: -10 }}
          />
        ) : null}
      </View>

      <ScrollView
        ref={scroll}
        horizontal
        pagingEnabled
        bounces={false}
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={onScroll}
        style={styles.flex}
        testID="onboarding-pager"
      >
        {/* 1 — la promesse */}
        <Page width={width}>
          <Art source={ART.promise} label={t('onboarding.art.promise')} />
          <View style={styles.copy}>
            <Text variant="title34" accessibilityRole="header" style={styles.title}>
              {t('onboarding.promiseTitle')}
            </Text>
            <Text variant="body17" weight="medium" style={styles.body}>
              {tList('onboarding.promiseSituations').join('  ')}
            </Text>
            <Text variant="body15" color="neutral400" style={styles.body}>
              {t('onboarding.promiseBody')}
            </Text>
          </View>
        </Page>

        {/* 2 — le problème */}
        <Page width={width}>
          <Art source={ART.problem} label={t('onboarding.art.problem')} />
          <View style={styles.copy}>
            <Text variant="title34" accessibilityRole="header" style={styles.title}>
              {t('onboarding.problemTitle')}
            </Text>
            <Text variant="body17" weight="medium" style={styles.body}>
              {t('onboarding.problemSubtitle')}
            </Text>
            <Text variant="body15" color="neutral400" style={styles.body}>
              {tList('onboarding.problemSymptoms').join(' ')} {t('onboarding.problemClosing')}
            </Text>
          </View>
        </Page>

        {/* 3 — comment ça marche */}
        <Page width={width}>
          <View style={[styles.hero, { justifyContent: 'flex-end' }]}>
            <Art source={ART.how} label={t('onboarding.art.how')} size={200} flex={false} />
            <View style={styles.steps}>
              {STEPS.map(([Icon, key], i) => (
                <View key={key} style={styles.step}>
                  <View style={[styles.stepIcon, { backgroundColor: alpha(palette.accent, 0.14) }]}>
                    <Icon size={15} weight="duotone" color={palette.accentRamp[300]} />
                  </View>
                  <Text variant="body14" style={{ flex: 1 }}>
                    <Text variant="body14" color="neutral500">
                      {i + 1}.{' '}
                    </Text>
                    {t(`onboarding.howSteps.${key}`)}
                  </Text>
                </View>
              ))}
            </View>
          </View>
          <View style={styles.copy}>
            <Text variant="title28" accessibilityRole="header" style={styles.title}>
              {t('onboarding.howTitle')}
            </Text>
            <Text variant="body15" color="neutral400" style={styles.body}>
              {t('onboarding.howGoal')}
            </Text>
          </View>
        </Page>

        {/* 4 — le niveau */}
        <Page width={width}>
          <View style={[styles.hero, { justifyContent: 'flex-end', gap: 10 }]}>
            <Art source={ART.level} label={t('onboarding.art.level')} size={200} flex={false} />
            {LEVEL_GROUPS.map((g) => {
              const selected = group === g.key;
              return (
                <Tappable
                  key={g.key}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: selected }}
                  accessibilityLabel={`${t(`library.levels.${g.key}`)} · ${t(`library.levelCodes.${g.key}`)}`}
                  onPress={() => setGroup(g.key)}
                  pressScale={0.985}
                  style={[
                    styles.level,
                    {
                      backgroundColor: selected ? palette.primaryFill : palette.glass,
                      borderColor: selected ? alpha(palette.accent, 0.5) : palette.glassBorder,
                    },
                  ]}
                >
                  <View style={{ flex: 1, gap: 3 }}>
                    <View style={styles.levelHead}>
                      <Text variant="body17" weight="semibold">
                        {t(`library.levels.${g.key}`)}
                      </Text>
                      <Text variant="caption12" color={selected ? 'accent300' : 'neutral500'}>
                        {t(`library.levelCodes.${g.key}`)}
                      </Text>
                    </View>
                    <Text variant="caption13" color="neutral400">
                      {t(`onboarding.levelHints.${g.key}`)}
                    </Text>
                  </View>
                  {selected ? (
                    <View style={[styles.check, { backgroundColor: palette.accent }]}>
                      <Check size={12} weight="bold" color={palette.onPrimary} />
                    </View>
                  ) : null}
                </Tappable>
              );
            })}
          </View>
          <View style={styles.copy}>
            <Text variant="title34" accessibilityRole="header" style={styles.title}>
              {t('onboarding.levelTitle', {
                language: languageByCode(settings.targetLanguage).label.toLowerCase(),
              })}
            </Text>
            <Text variant="body17" color="neutral400" style={styles.body}>
              {t('onboarding.levelBody')}
            </Text>
          </View>
        </Page>
      </ScrollView>

      <View style={[styles.footer, { paddingBottom: Math.max(insets.bottom, 16) + 8 }]}>
        <View
          style={styles.dots}
          accessibilityRole="progressbar"
          accessibilityValue={{ now: page + 1, min: 1, max: PAGES }}
        >
          {Array.from({ length: PAGES }).map((_, i) => (
            <Dot key={i} on={i === page} />
          ))}
        </View>
        <PillButton
          label={t(last ? 'onboarding.start' : 'onboarding.next')}
          onPress={last ? finish : () => goTo(page + 1)}
          icon={last ? <ArrowRight size={17} weight="bold" /> : undefined}
        />
      </View>
    </View>
  );
}

function Page({ width, children }: { width: number; children: React.ReactNode }) {
  return <View style={[styles.page, { width }]}>{children}</View>;
}

/** Illustration en haut de page ; `flex` la laisse occuper tout l'espace libre. */
function Art({
  source,
  label,
  size,
  flex = true,
}: {
  source: ImageSourcePropType;
  label: string;
  size?: number;
  flex?: boolean;
}) {
  return (
    <View style={flex ? styles.hero : styles.artFixed}>
      <Image
        source={source}
        accessibilityLabel={label}
        accessibilityRole="image"
        resizeMode="contain"
        style={flex ? styles.artFlex : { width: size, height: size }}
      />
    </View>
  );
}

function Dot({ on }: { on: boolean }) {
  const { palette } = useTheme();
  const style = useAnimatedStyle(() => ({
    width: withSpring(on ? 22 : 7, motion.snap),
    opacity: withSpring(on ? 1 : 0.35, motion.snap),
  }));
  return (
    <Animated.View style={[styles.dot, { backgroundColor: palette.accentRamp[300] }, style]} />
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    paddingHorizontal: 24,
    minHeight: 44,
  },
  page: { flex: 1, paddingHorizontal: 24, paddingTop: 8, paddingBottom: 12, gap: 24 },
  hero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  artFlex: { width: '100%', height: '100%', maxHeight: 340 },
  artFixed: { alignItems: 'center', marginBottom: 14 },
  copy: { gap: 10, paddingBottom: 8 },
  title: { letterSpacing: -0.8 },
  body: { lineHeight: 24, maxWidth: 340 },
  steps: { width: '100%', gap: 10 },
  step: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepIcon: {
    width: 30,
    height: 30,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  level: {
    width: '100%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 14,
    paddingHorizontal: 16,
    borderRadius: 18,
    borderWidth: 1,
  },
  levelHead: { flexDirection: 'row', alignItems: 'baseline', gap: 8 },
  check: {
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
  },
  footer: { paddingHorizontal: 24, gap: 18 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6 },
  dot: { height: 7, borderRadius: 999 },
});
